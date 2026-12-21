all: up

up: .env secrets/jwt-private.pem
	docker compose up --build -d

.env:
	cp .env.example .env

secrets/jwt-private.pem:
	mkdir -p secrets
	openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out secrets/jwt-private.pem
	openssl rsa -pubout -in secrets/jwt-private.pem -out secrets/jwt-public.pem

down:
	docker compose down

clean:
	docker compose down -v

fclean: clean
	docker system prune -a --volumes

re: fclean all

.PHONY: up re fclean clean all
