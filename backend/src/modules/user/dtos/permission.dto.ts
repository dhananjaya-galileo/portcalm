import { IsString, IsBoolean, IsOptional, MaxLength, IsNotEmpty } from 'class-validator';

/**
 * DTO for creating a new permission
 */
export class CreatePermissionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  moduleCode!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  action!: string;

  @IsBoolean()
  @IsOptional()
  canRead?: boolean;

  @IsBoolean()
  @IsOptional()
  canWrite?: boolean;
}

/**
 * DTO for updating an existing permission
 */
export class UpdatePermissionDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  id?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  moduleCode?: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  action?: string;

  @IsBoolean()
  @IsOptional()
  canRead?: boolean;

  @IsBoolean()
  @IsOptional()
  canWrite?: boolean;
}

/**
 * DTO for permission response
 */
export class PermissionResponseDto {
  id!: string;
  moduleCode!: string;
  action!: string;
  canRead!: boolean;
  canWrite!: boolean;
  createdAt!: Date;

  constructor(data: any) {
    this.id = data.id;
    this.moduleCode = data.moduleCode;
    this.action = data.action;
    this.canRead = data.canRead;
    this.canWrite = data.canWrite;
    this.createdAt = data.createdAt;
  }
}

/**
 * DTO for filtering permissions
 */
export class FilterPermissionDto {
  @IsString()
  @IsOptional()
  moduleCode?: string;

  @IsString()
  @IsOptional()
  action?: string;

  @IsBoolean()
  @IsOptional()
  canRead?: boolean;

  @IsBoolean()
  @IsOptional()
  canWrite?: boolean;
}

/**
 * DTO for permission query with pagination
 */
export class PermissionQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  page?: number;

  @IsOptional()
  limit?: number;

  @IsOptional()
  sortBy?: string;

  @IsOptional()
  sortOrder?: 'asc' | 'desc';
}