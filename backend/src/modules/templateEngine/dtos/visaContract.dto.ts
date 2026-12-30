export class EmployeeDetailsDto {
  name: string;
  email: string;
  employeeId?: string;
  department?: string;
  position?: string;
  nationality?: string;
  passportNumber?: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;

  constructor(data: Partial<EmployeeDetailsDto>) {
    this.name = data.name || "";
    this.email = data.email || "";
    this.employeeId = data.employeeId;
    this.department = data.department;
    this.position = data.position;
    this.nationality = data.nationality;
    this.passportNumber = data.passportNumber;
    this.phone = data.phone;
    this.address = data.address;
    this.city = data.city;
    this.country = data.country;
  }

  validate(): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!this.name || this.name.trim() === "") {
      errors.push("Employee name is required");
    }

    if (!this.email || this.email.trim() === "") {
      errors.push("Employee email is required");
    } else if (!this.validateEmail(this.email)) {
      errors.push("Invalid email format");
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  private validateEmail(email: string): boolean {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  }
}
