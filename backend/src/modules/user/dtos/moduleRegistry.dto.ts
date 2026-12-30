


/**
 * Base fields shared across create/update
 */
export interface ModuleRegistryBaseDTO {
  code: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  canRead?: boolean;
  canWrite?: boolean;
}

/**
 * DTO for creating a single ModuleRegistry
 */
export interface CreateModuleRegistryDTO extends ModuleRegistryBaseDTO {}

/**
 * DTO for bulk creation
 */
export interface CreateBulkModuleRegistryDTO {
  data: CreateModuleRegistryDTO[];
}

/**
 * DTO for updating a ModuleRegistry (all fields optional)
 */
export type UpdateModuleRegistryDTO = Partial<ModuleRegistryBaseDTO>;

/**
 * Query parameters for findAll and count operations
 */
export interface FindModuleRegistryQueryDTO {
  isActive?: boolean;
  skip?: number;
  take?: number;
}

/**
 * Response DTO – what you return to the client (includes generated fields)
 */
export interface ModuleRegistryResponseDTO extends ModuleRegistryBaseDTO {
  id: string;
  isActive: boolean; // always present, default true in DB
}

/**
 * For pagination responses (optional – useful if you return list with metadata)
 */
export interface PaginatedModuleRegistryResponseDTO {
  data: ModuleRegistryResponseDTO[];
  total: number;
  skip?: number;
  take?: number;
}