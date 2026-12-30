// peopleManagement.dto.ts
import {
  IsString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsNotEmpty,
  MinLength,
  MaxLength,
  Matches,
} from "class-validator";
import { Role } from "../../../config/roles";

/**
 * DTO for creating a person in People Management
 */
export class CreatePeopleManagementDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(255)
  name!: string;

  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/, {
    message: "Phone number must be a valid format",
  })
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  team?: string;

  @IsEnum(Role)
  @IsNotEmpty()
  role!: Role;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/**
 * DTO for updating a person in People Management
 */
export class UpdatePeopleManagementDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/, {
    message: "Phone number must be a valid format",
  })
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  team?: string;

  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/**
 * Response DTO for People Management
 */
export class PeopleManagementResponseDto {
  id: string;
  name: string;
  email: string;
  phone?: string;
  team?: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;

  constructor(person: any) {
    this.id = person.id;
    this.name = person.name;
    this.email = person.email;
    this.phone = person.phone;
    this.team = person.team;
    this.role = person.role;
    this.createdAt = person.createdAt;
    this.updatedAt = person.updatedAt;
    this.isActive = person.isActive;
  }
}

/**
 * Query DTO for filtering People Management records
 */
export class PeopleManagementQueryDto {
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  team?: string;

  @IsOptional()
  @IsString()
  search?: string; // For searching by name or email

  @IsOptional()
  @IsString()
  skip?: string; // Pagination

  @IsOptional()
  @IsString()
  take?: string; // Pagination
}

/**
 * DTO for bulk operations
 */
export class BulkUpdatePeopleManagementDto {
  @IsNotEmpty()
  ids!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  team?: string;

  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/**
 * DTO for soft delete
 */
export class SoftDeletePeopleManagementDto {
  @IsNotEmpty()
  @IsString()
  id!: string;
}

/**
 * DTO for bulk soft delete
 */
export class BulkSoftDeletePeopleManagementDto {
  @IsNotEmpty()
  ids!: string[];
}

/**
 * List Response DTO with pagination info
 */
export class PeopleManagementListResponseDto {
  data: PeopleManagementResponseDto[];
  total: number;
  skip: number;
  take: number;

  constructor(
    people: any[],
    total: number,
    skip: number = 0,
    take: number = 10
  ) {
    this.data = people.map((person) => new PeopleManagementResponseDto(person));
    this.total = total;
    this.skip = skip;
    this.take = take;
  }
}