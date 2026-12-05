import type { Request, Response, NextFunction } from "express";
import * as workspaceService from "@/modules/workspace/workspace.service"

export async function getWorkspaces( // extracting the user ID from the request and passing it to the service layer
  req: Request,
  res: Response,
  next: NextFunction,
) {
  // const userId: string = req.user.id;
  const userId: string = "1"; // ! 

  const workspaces = await workspaceService.getWorkspacesByUserId(userId);
  res.status(200).json(workspaces);
}
export async function createWorkspace( // extracting the user ID from the request and passing it to the service layer
  req: Request,
  res: Response,
  next: NextFunction,
) {
  /*
    TODO:
      - extract the user info from the body.
      - remove the hardcoded user info
      - replace the if condition with zod validation to share the validation among the fronend and backend
  */
  const ownerId: string = "3"; // !  
  const { name, description } = req.body;

  const workspace = await workspaceService.createWorkspace(ownerId, name, description);
  res.status(201).json({ data: workspace });
}