export const slugify = (text: string): string => {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
};

/**
 * Build "slug~id"
 */
export const buildSlugId = (name: string, id: string): string => {
  return `${slugify(name)}~${id}`;
};

/**
 * Extract id from:
 * "slug~uuid"
 * OR old "slug--uuid"
 * OR just "uuid"
 */
export const extractId = (value: string): string => {
  if (!value) return value;

  if (value.includes("~")) {
    return value.split("~")[1] || value;
  }

  if (value.includes("--")) {
    const parts = value.split("--");
    return parts[parts.length - 1] || value;
  }

  return value;
};

/**
 * Extract slug
 */
export const extractSlug = (value: string): string => {
  if (!value) return value;

  if (value.includes("~")) {
    return value.split("~")[0];
  }

  if (value.includes("--")) {
    return value.split("--")[0];
  }

  return value;
};

/** UUID v4 regex – matches standard uuid format */
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isUuid = (value: string): boolean =>
  Boolean(value && UUID_REGEX.test(value));

/**
 * Convert slug back to display name (e.g. "lasith-malinga" → "Lasith Malinga")
 */
export const slugToDisplayName = (slug: string): string =>
  slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Format department name for display – replace underscores with spaces */
export const formatDepartmentName = (
  name: string | undefined | null,
): string => (name ? String(name).replace(/_/g, " ") : "");
