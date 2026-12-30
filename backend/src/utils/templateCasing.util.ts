// Only these template tags are re-cased. Everything else is rendered exactly as supplied.
const NAME_KEY = /^(full_name(_\d)?|f\d_name|name|employee_name|employee_full_name|employee_short_name|salutation|salutation_name|acknowledgment_employee_name|applicant_name|candidate_name|requestor_name|payee|amount_paid_to|handed_over_name|received_by_name|verified_by_name|ceo_name|visa_team_head_name|sign_name|approver_name|nationality(_\d)?|country_\d|dep_country|gender(_\d)?|relation(_\d)?|relationship|visa_type|entry_type)$/;
const TITLE_KEY = /^(designation|designation_title|employee_designation|new_designation|old_designation|position|department|employee_department|division_name|main_division|address|address_line_[12]|employee_address|requestor_address|residential_address_line_[12]|permanent_address|work_location|office_location)$/;

/** Capitalise each word; words typed in ALL CAPS are lowered first (names). */
const capName = (v: string) =>
  v.replace(/\S+/g, (w) => {
    const base = w.length > 1 && !w.includes(".") && w === w.toUpperCase() ? w.toLowerCase() : w;
    return base.charAt(0).toUpperCase() + base.slice(1);
  });

/** Only upper-case the first letter of lower-case words; keeps "IT", "BPO". */
const capTitle = (v: string) =>
  v.replace(/(^|\s)([a-z])/g, (_, s: string, l: string) => s + l.toUpperCase());

export function applyTemplateCasing(value: unknown, key = ""): unknown {
  if (typeof value === "string") {
    if (NAME_KEY.test(key)) return capName(value);
    if (TITLE_KEY.test(key)) return capTitle(value);
    return value;
  }
  // array items keep the key of the field that holds them (employee_address loop)
  if (Array.isArray(value)) return value.map((v) => applyTemplateCasing(v, key));
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, applyTemplateCasing(v, k)]),
    );
  }
  return value;
}
