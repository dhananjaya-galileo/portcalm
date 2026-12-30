import { LucideIcon } from "lucide-react";
import { Role } from "@/constants/roles";

export interface SidebarItem {
  title: string;
  href?: string;
  icon: LucideIcon;
  moduleCode?: string;
  roles?: Role[];
  children?: SidebarItem[];
  dashboard?: string;
  items?: any;
  /** When true, this item is only shown if the user has subordinates (fetched from API) */
  showOnlyWhenHasSubordinates?: boolean;
  /** When true, this item is hidden if the user has subordinates */
  hideWhenHasSubordinates?: boolean;
  badgeKey?: string;
  /** When true, item is visible but non-clickable and visually muted */
  disabled?: boolean;
}