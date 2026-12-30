export interface CreateNotificationDTO {
  userId: string;
  title: string;
  message: string;
  type: string;
  priority: string;
  isActionRequired?: boolean;
  actionUrl?: string;
  metadata?: any;
  employeeId?: string;
  employeeName?: string;
  deadline?: Date;
}

export interface NotificationFilterDTO {
  isRead?: string;
  type?: string;
  priority?: string;
  startDate?: string;
  endDate?: string;
  limit?: string;
  offset?: string;
}
