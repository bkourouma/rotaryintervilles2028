// Schémas des actions sur les appartenances et la trésorerie. Module pur.
import { z } from "zod";

import {
  commissionSchema,
  erreurDeType,
  identifiantSchema,
  roleCommissionSchema,
} from "./commun";

const cible = { compteId: identifiantSchema, commission: commissionSchema };

export const ajoutAppartenanceSchema = z.object(
  { ...cible, role: roleCommissionSchema.default("MEMBRE") },
  { error: erreurDeType() },
);
export type AjoutAppartenance = z.output<typeof ajoutAppartenanceSchema>;

export const changementRoleSchema = z.object(
  { ...cible, role: roleCommissionSchema },
  { error: erreurDeType() },
);
export type ChangementRole = z.output<typeof changementRoleSchema>;

export const retraitAppartenanceSchema = z.object(cible, { error: erreurDeType() });
export type RetraitAppartenance = z.output<typeof retraitAppartenanceSchema>;

export const compteIdSchema = identifiantSchema;
