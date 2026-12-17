# Real-time infrastructure — Technical documentation

## 1. Purpose and scope

The backend uses Socket.IO to deliver events to connected clients without requiring a new HTTP request for every update. Express continues to handle REST endpoints, and PostgreSQL remains the source of truth for persistent data.

This document describes the shared networking infrastructure, not the business rules or API contract of any particular chat module. See `workspaceChatDOC.md` for the workspace-specific contract.

The current design uses Node.js, TypeScript, Express, Socket.IO, JWT cookie authentication and an Nginx reverse proxy. One Node.js HTTP server hosts both Express and Socket.IO. Room membership is maintained by the default in-memory adapter.

## 2. What is a socket?

A socket is an operating-system abstraction through which a process communicates with another endpoint. On Linux, a network socket is represented by a file descriptor. Applications use system calls such as `socket()`, `bind()`, `listen()`, `accept()`, `connect()`, `send()` and `recv()` to interact with it.

A TCP server typically follows this lifecycle:

```text
socket() -> bind() -> listen() -> accept()
                                   |
                                   +-- connected socket -> send()/recv()
```

- `socket()` creates a communication endpoint.
- `bind()` associates the listening socket with a local address and port.
- `listen()` makes it available for incoming connections.
- `accept()` returns a separate connected socket for an incoming connection. The listening socket remains available for other clients.
- `send()` and `recv()` transfer bytes through a connected socket.

A TCP connection is identified by its local and remote IP addresses and ports (within the relevant network namespace). Many clients can therefore connect to the same server port simultaneously.

```text
Client A: 192.0.2.10:51001 ----+
Client B: 192.0.2.10:51002 ----+--> Server: 192.0.2.20:3000
Client C: 192.0.2.11:52001 ----+
```

The client ports above are illustrative ephemeral ports. The kernel maintains separate connection state and buffers for each connection. The server does not allocate a new listening port per client.


## 3. HTTP versus WebSocket

HTTP normally follows a request/response model. HTTP keep-alive allows multiple requests to reuse a TCP connection, but does not itself provide arbitrary unsolicited application messages from the server.

Polling repeatedly asks the server for updates. Long polling holds a request open until an update or timeout occurs, then issues another request. WebSocket instead establishes a persistent, bidirectional channel.

```text
HTTP polling                 WebSocket
Client       Server          Client       Server
  |-- GET ---->|               |-- upgrade ->|
  |<-- data ---|               |<-- 101 -----|
  |-- GET ---->|               |<-- event ---|
  |<-- data ---|               |-- event --->|
  |-- GET ---->|               |<-- event ---|
```

### WebSocket handshake

For the HTTP/1.1 upgrade used by this architecture, the client sends an HTTP request resembling:

```http
GET /socket.io/?EIO=4&transport=websocket HTTP/1.1
Host: example.test
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Version: 13
Sec-WebSocket-Key: <random base64 value>
Origin: https://example.test
```

If accepted, the server responds with `101 Switching Protocols`, including `Upgrade`, `Connection` and a computed `Sec-WebSocket-Accept` header. The latter confirms the protocol handshake; it is not user authentication.

After the upgrade, the connection carries WebSocket frames rather than ordinary HTTP request/response messages.

## 4. WebSocket, Engine.IO and Socket.IO

These are different layers, not interchangeable names.

```text
Application events       workspace:join, message:new, ...
        |
Socket.IO                named events, ACKs, namespaces, rooms
        |
Engine.IO                transport, heartbeat, session management
        |
WebSocket / HTTP polling framing and transport
        |
TLS (when HTTPS/WSS)     encryption and peer authentication
        |
TCP                      reliable ordered byte stream
        |
IP                       packet addressing and routing
```

Engine.IO supports HTTP long polling and WebSocket. Its normal connection flow may begin with polling and upgrade to WebSocket. Socket.IO adds an application protocol on top of Engine.IO, including event names, acknowledgements, namespaces, rooms and client reconnection support.


### Why Socket.IO?

| Option | Characteristics |
|---|---|
| HTTP polling | Simple but repeatedly sends requests, even without updates |
| Server-Sent Events | Server-to-client streaming; client writes use another request |
| Native WebSocket | Bidirectional and lightweight; application must build event routing, reconnection and related conventions |
| Socket.IO | Provides those higher-level abstractions at the cost of additional protocol overhead and a matching client library |

Socket.IO is a practical fit for the project's multiple real-time features. It is not inherently faster than raw WebSocket.

## 5. Backend initialization

Express is a request handler. `app.listen()` is a convenience method that creates and starts an HTTP server. To attach Socket.IO to the same server explicitly, the entry point uses Node's `createServer()` instead.

Representative `src/server.ts`:

```ts
import { createServer } from "node:http";
import app from "@/app";
import { initializeSocket } from "@/realtime/socket";

const PORT = Number(process.env.PORT ?? 3000);
const httpServer = createServer(app);

initializeSocket(httpServer);

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`Backend listening on port ${PORT}`);
});
```

`createServer(app)` connects Express to Node's HTTP request handling. Socket.IO attaches its transport handlers to that same server, including handling WebSocket upgrade requests. `listen()` binds the listening port. Do not additionally call `app.listen()` for this architecture.

Binding to `0.0.0.0` makes the service listen on all IPv4 interfaces in its environment, which is useful inside a Docker container. It does not by itself publish the container port to the internet.

### Real-time module organization

```text
src/realtime/
  socket.ts                         initialization and server access
  socket.types.ts                   socket authentication data and types
  middlewares/
    socket-auth.middleware.ts       handshake authentication
  handlers/                         incoming event handling
  emitters/                         outgoing event delivery
  utils/
    rooms.ts                        room naming conventions
```

Handlers translate network events into application operations. Services enforce business rules, repositories access PostgreSQL, and emitters deliver outgoing events. The exact module names can evolve without changing the underlying transport.

### Server instance and lifecycle

The module stores a single Socket.IO server instance and exposes `getIO()` to other modules. The following excerpt illustrates the initialization pattern; feature-specific registrations are omitted.

```ts
import type { Server as HTTPServer } from "node:http";
import { Server } from "socket.io";
import type { AppSocketServer } from "./socket.types";
import { socketAuthenticate } from "./middlewares/socket-auth.middleware";
import { userRoom } from "./utils/rooms";

let io: AppSocketServer | undefined;

export function initializeSocket(httpServer: HTTPServer): AppSocketServer {
  if (io) throw new Error("Socket.IO is already initialized");
  const allowedOrigin = process.env.FRONTEND_ORIGIN;
  if (!allowedOrigin) throw new Error("FRONTEND_ORIGIN is not configured");

  io = new Server(httpServer, {
    cors: { origin: allowedOrigin, credentials: true },
    allowRequest: (req, callback) => {
      callback(null, req.headers.origin === allowedOrigin);
    },
  });

  io.use(socketAuthenticate);
  io.on("connection", (socket) => {
    socket.join(userRoom(socket.data.userId));
    // Register feature-specific handlers here.
    const timer = setTimeout(() => socket.disconnect(true),
      Math.max(0, socket.data.expiresAt - Date.now()));
    socket.on("disconnect", () => clearTimeout(timer));
  });
  return io;
}

export function getIO(): AppSocketServer {
  if (!io) throw new Error("Socket.IO has not been initialized");
  return io;
}
```

The singleton is local to the Node.js process. It is not a shared instance across containers or machines.

## 6. Reverse proxy and Docker networking

The browser connects to the public Nginx origin. Nginx forwards REST and Socket.IO traffic to the backend over the Docker network.

```text
Browser -- HTTPS/WSS --> Nginx -- HTTP/WebSocket --> Node.js:3000
                            /api/...                  Express
                            /socket.io/...            Socket.IO
```

Nginx terminates the public connection and establishes an upstream connection. These are separate TCP connections. If TLS terminates at Nginx, the upstream connection is not automatically encrypted.

Illustrative Nginx configuration (service name and port depend on deployment):

```nginx
# http context
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

# inside server context
location /socket.io/ {
    proxy_pass http://backend:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 75s;
}
```

`Upgrade` and `Connection` are hop-by-hop headers and must be handled explicitly for this HTTP/1.1 proxy configuration. The read timeout should exceed the Engine.IO heartbeat interval plus its timeout, with reasonable margin. Typical defaults are 25 seconds and 20 seconds respectively; configuration can change them.

No separate public Socket.IO port is required. The default transport path is `/socket.io/`, which is distinct from a Socket.IO namespace.

## 7. Connection authentication and origin policy

The project uses the existing HttpOnly `access_token` cookie, containing a JWT signed with HS256 and valid for 15 minutes from issuance. The cookie path is `/`, so it is eligible for the Socket.IO handshake. The refresh cookie is scoped to `/api/v1/auth` and is not needed by Socket.IO.

The browser supplies eligible cookies automatically. JavaScript does not need to read the HttpOnly token. Express authentication middleware does not automatically authenticate Socket.IO connections.

```text
Transport handshake -> origin check -> Engine.IO connection
    -> Socket.IO middleware -> verify JWT and active user
    -> authenticated connection -> register event handlers
```

The socket middleware reads `socket.handshake.headers.cookie`, extracts the access token, verifies it using the existing JWT service, checks the user is active, and stores the authenticated identity and expiration in `socket.data`.

```ts
export interface SocketData {
  userId: string;
  expiresAt: number; // Unix timestamp in milliseconds
}
```

Calling `next()` accepts the Socket.IO connection; calling `next(new Error("UNAUTHORIZED"))` rejects it. Authentication errors reach the client through `connect_error`. Transport-level rejection may instead produce a generic connection error.

JWT verification must check the signature and relevant claims, not merely decode the token. Client-supplied user IDs must never replace the authenticated identity. Authentication establishes who the user is; authorization still determines which resources and events they may access.

## 8. Socket identity, rooms and namespaces

A Socket.IO `Socket` is an application-level object representing a connection to a namespace, not the raw operating-system file descriptor. Its `socket.id` is an ephemeral connection identifier. A user may have several sockets through multiple browser tabs or devices, and reconnection normally produces a new socket ID.

Rooms are server-side groups of sockets within a namespace. Joining a room does not create another TCP connection, database record or port. It updates the adapter's membership data structures.

The default adapter conceptually maintains two maps:

```text
rooms: room name -> Set<socket ID>
sids:  socket ID -> Set<room name>
```

For example:

```text
user:9       -> {socketA, socketB}
workspace:42 -> {socketA, socketB, socketC}
```

Per-user rooms allow delivery to all active connections belonging to one user. Resource-specific rooms allow scoped broadcasting. Room names should be generated consistently by the server; knowing a room name must not grant permission to join it.

```ts
socket.join(`user:${socket.data.userId}`);
socket.join("example:42"); // only after resource authorization
socket.leave("example:42");
```

Joining twice does not duplicate membership. On disconnection, Socket.IO automatically removes the socket from its rooms. Namespaces are a different abstraction: they separate logical event channels and middleware, potentially multiplexed over one underlying transport. The current architecture uses the default namespace.

## 9. Events, acknowledgements and broadcasting

Socket.IO uses named application events. The event handler receives deserialized arguments rather than raw TCP bytes.

```ts
socket.on("example:request", (payload, ack) => {
  if (typeof ack !== "function") return;
  // Validate payload and authorize the operation before acting.
  ack({ success: true });
});
```

An acknowledgement is an application-protocol response correlated with an event identifier. It is not a TCP ACK, an HTTP status code or an automatic guarantee of persistence. Its meaning depends on when the handler invokes it. Clients can use acknowledgement timeouts; a timeout does not prove the operation failed.

Common delivery methods:

| Expression | Recipients |
|---|---|
| `socket.emit(event, data)` | The current socket |
| `io.emit(event, data)` | All sockets in the default namespace |
| `io.to(room).emit(event, data)` | All sockets in the room, including the sender if subscribed |
| `socket.to(room).emit(event, data)` | Room members except the current socket |
| `io.in(room).socketsLeave(otherRoom)` | Removes matching sockets from another room |

Every incoming payload is untrusted. TypeScript types are erased at runtime; Zod or equivalent runtime validation is still required. Socket handlers must handle asynchronous errors themselves because Express's HTTP error middleware does not catch them.

Empty event interfaces in Socket.IO generics can prevent custom event names from type-checking. Explicit event maps provide compile-time safety; a permissive event map is an alternative when simplicity is preferred. Neither replaces runtime validation.


### Related project documentation

- `workspaceChatDOC.md` — concrete REST and Socket.IO workspace event contract.
- Authentication technical handoff — JWT verification, cookie policy and refresh lifecycle.
- `membersDOC.md` — workspace membership and access rules.
