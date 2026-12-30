import { Request, Response } from "express";
import { UserRequest } from "../../../types/express";
import { ConfigService } from "../services/config.service";
import { ConfigKey } from "../validators/config.schema";

export class ConfigController {
  private service = new ConfigService();

  getConfig = async (req: Request, res: Response) => {
    const key = req.params.key as ConfigKey;
    return this.service.getConfig(key, (req as UserRequest).user.role);
  };

  updateConfig = async (req: Request, res: Response) => {
    const key = req.params.key as ConfigKey;
    const { value } = req.body;
    return this.service.updateConfig(key, value, (req as UserRequest).user.role);
  };
}
