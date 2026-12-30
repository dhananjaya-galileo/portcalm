type FieldConfig = {
    pageIndex: number;
    fontSize?: number;
    boxWidth?: number;
    boxHeight?: number;
    // single-row fields
    startX?: number;
    y?: number;
    endX?: number;  // auto-calculates boxWidth = (endX - startX) / boxCount
    endY?: number;  // auto-calculates boxHeight = endY - y
    boxCount?: number;
    // multi-row fields (overrides startX / y / boxCount)
    rows?: FieldRow[];
};

type FieldRow = {
    startX: number;
    y: number;
    boxCount: number;
    pageIndex?: number; // overrides FieldConfig.pageIndex for cross-page rows
    endX?: number;      // auto-calculates boxWidth = (endX - startX) / boxCount
    endY?: number;      // auto-calculates boxHeight = endY - y
};

export const FIELD_REGISTRY: Record<string, FieldConfig> = {

    // Page 0
    pn: { pageIndex: 0, startX: 179.5, y: 245.5, fontSize: 11, boxHeight: 13, endX: 301.5, boxCount: 10 },
    p_poi: { pageIndex: 0, startX: 390, y: 245, fontSize: 11, boxCount: 0, boxHeight: 13, endX: 487.5 },
    p_doi: { pageIndex: 0, startX: 204, y: 273, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    p_doe: { pageIndex: 0, startX: 390, y: 274, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    ppn: { pageIndex: 0, startX: 179.5, y: 305, fontSize: 11, boxHeight: 13, endX: 301.5, boxCount: 10 },
    pp_poi: { pageIndex: 0, startX: 391, y: 304, fontSize: 11, boxCount: 0, boxHeight: 13 },
    pp_doi: { pageIndex: 0, startX: 204, y: 332, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    pp_doe: { pageIndex: 0, startX: 390, y: 332, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    full_name_1: { pageIndex: 0, startX: 68.5, y: 363, fontSize: 11, boxCount: 34, boxHeight: 13, endX: 487.5 },
    full_name_2: { pageIndex: 0, startX: 68.5, y: 377, fontSize: 11, boxCount: 34, boxHeight: 13, endX: 487.5 },
    nationality: { pageIndex: 0, startX: 131, y: 399, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    na_date: { pageIndex: 0, startX: 168, y: 432, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    na_place: { pageIndex: 0, startX: 391, y: 432, fontSize: 11, boxCount: 0, boxHeight: 13 },
    na_nationality: { pageIndex: 0, startX: 217, y: 453, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    gender_male: { pageIndex: 0, startX: 168, y: 475, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    gender_female: { pageIndex: 0, startX: 291, y: 475, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    dob: { pageIndex: 0, startX: 131, y: 505, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    pob: { pageIndex: 0, startX: 217, y: 529, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    poc: { pageIndex: 0, startX: 365, y: 528, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    cs_single: { pageIndex: 0, startX: 180, y: 549, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    cs_married: { pageIndex: 0, startX: 266, y: 551, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    cs_widowed: { pageIndex: 0, startX: 366, y: 548, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    cs_divorced: { pageIndex: 0, startX: 465, y: 549, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    sp_full_name_1: { pageIndex: 0, startX: 130, y: 584, fontSize: 11, boxWidth: 12, boxCount: 29, boxHeight: 13 },
    sp_full_name_2: { pageIndex: 0, startX: 130, y: 600, fontSize: 11, boxWidth: 12, boxCount: 29, boxHeight: 13 },
    sp_nationality: { pageIndex: 0, startX: 130, y: 628, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    sp_post_1: { pageIndex: 0, startX: 328, y: 628, fontSize: 11, boxWidth: 12, boxCount: 13, boxHeight: 13 },
    sp_post_2: { pageIndex: 0, startX: 328, y: 644, fontSize: 11, boxWidth: 12, boxCount: 13, boxHeight: 13 },
    sp_post_3: { pageIndex: 0, startX: 328, y: 660, fontSize: 11, boxWidth: 12, boxCount: 13, boxHeight: 13 },
    sp_passport: { pageIndex: 0, startX: 131, y: 655, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    sp_passport_doe: { pageIndex: 0, startX: 230, y: 685, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    ap_height: { pageIndex: 0, startX: 229, y: 709, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    idm: { pageIndex: 0, startX: 230, y: 727, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    dom_add: {
        pageIndex: 0, fontSize: 11, boxHeight: 13,
        rows: [
            { startX: 191.5, y: 766.5, boxCount: 24, endX: 487.5 },
            { startX: 191.5, y: 24.5,  boxCount: 24, endX: 488,   pageIndex: 1 },
        ],
    },

    // Page 1
    sri_add: { pageIndex: 1, startX: 194, y: 45, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    ocu: { pageIndex: 1, startX: 193, y: 81, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    mob: { pageIndex: 1, startX: 379, y: 105, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    email: { pageIndex: 1, startX: 379, y: 123, fontSize: 11, boxWidth: 12, boxHeight: 13, boxCount: 9 },
    salary: { pageIndex: 1, startX: 242, y: 281, fontSize: 11, boxWidth: 12, boxHeight: 13, boxCount: 9 },
    cat16b_investor: { pageIndex: 1, startX: 155.5, y: 256.5, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    cat16b_expatriate: { pageIndex: 1, startX: 317.5, y: 254.5, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    cat16b_dependant: { pageIndex: 1, startX: 453, y: 255.2, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    rv_reason: {
        pageIndex: 1, fontSize: 11, boxHeight: 13,
        rows: [
            { startX: 80.5, y: 531, boxCount: 33, endX: 488 },
            { startX: 80.5, y: 545, boxCount: 33, endX: 488 },
        ],
    },
    pa_yes: { pageIndex: 1, startX: 254.5, y: 631, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    pa_no: { pageIndex: 1, startX: 328, y: 629.5, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    ev_doi: { pageIndex: 1, startX: 216.5, y: 664, endX: 313, fontSize: 11, boxHeight: 13, boxCount: 8, endY: 664 },
    ev_poi: { pageIndex: 1, startX: 265.5, y: 683.5, fontSize: 11, boxHeight: 13, boxCount: 14, endX: 438, endY: 684 },
    le_doi: { pageIndex: 1, startX: 265.5, y: 712.5, fontSize: 11, boxHeight: 13, boxCount: 8, endX: 364.5, endY: 713 },
    rv_fi: { pageIndex: 1, startX: 191, y: 575, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    rv_ex: { pageIndex: 1, startX: 378, y: 575, fontSize: 11, boxWidth: 12, boxHeight: 13 },
    rv_doa: { pageIndex: 1, startX: 217, y: 603, fontSize: 11, boxWidth: 12, boxHeight: 13, boxCount: 8 },
    rv_period: { pageIndex: 1, startX: 266, y: 730, fontSize: 11,boxHeight: 13, boxCount: 2, endX: 288.66 },

    // Page 2 (item 25 — previous residence visa)
    rv25_vn:          { pageIndex: 1, startX: 192, y: 766, fontSize: 11, boxHeight: 13, boxCount: 11, endX: 325.5 },
    rv25_doi:         { pageIndex: 2, startX: 191.5, y: 38, fontSize: 11, boxHeight: 13, boxCount: 8, endX: 288 },
    rv25_purpose: {
        pageIndex: 2, fontSize: 11, boxHeight: 13,
        rows: [
            { startX: 192, y: 57.5, boxCount: 24, endX: 487 },
            { startX: 192, y: 72.5, boxCount: 24, endX: 487 },
        ],
    },
    rv25_years:       { pageIndex: 2, startX: 290.5, y: 96.5, fontSize: 11, boxHeight: 13, boxCount: 2, endX: 314.5 },
    rv25_months:      { pageIndex: 2, startX: 389.5, y: 95, fontSize: 11,boxHeight: 13, boxCount: 2, endX: 412.5 },
    rv25_pn:          { pageIndex: 2, startX: 178, y: 137.5, fontSize: 11, boxHeight: 13, boxCount: 9, endX: 289 },
    rv25_p_doi:       { pageIndex: 2, startX: 391, y: 139, fontSize: 11, boxHeight: 13, boxCount: 8, endX: 488 },
    rv25_p_doe:       { pageIndex: 2, startX: 180, y: 167, fontSize: 11, boxHeight: 13, boxCount: 8, endX: 276 },
    rv25_p_poi:       { pageIndex: 2, startX: 390, y: 166, fontSize: 11, boxCount: 0, boxHeight: 13, endX: 487 },

    // Page 4 (summary / office-use page)
    rv_category: { pageIndex: 4, startX: 308.5, y: 582, fontSize: 11, boxCount: 0, boxHeight: 13 },
    final_name: { pageIndex: 4, startX: 180, y: 420, fontSize: 11, boxCount: 0, boxHeight: 13 },
    final_pn: { pageIndex: 4, startX: 174, y: 464, fontSize: 11, boxCount: 0, boxHeight: 13 },
    final_nationality: { pageIndex: 4, startX: 171, y: 499.5, fontSize: 11, boxCount: 0, boxHeight: 13 },
    final_gender: { pageIndex: 4, startX: 154.5, y: 540.5, fontSize: 11, boxCount: 0, boxHeight: 13 },
};