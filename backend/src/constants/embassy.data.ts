export interface EmbassyAddress {
    addressLine1: string;
    addressLine2?: string;
    template: string;
}

export const EMBASSY_DATA: Record<string, EmbassyAddress> = {
    Nepal: {
        addressLine1: "Embassy of Sri Lanka in Nepal (Kathmandu)",
        template: "nepal",
    },

    Pakistan: {
        addressLine1: "House No. 62, Ataturk Avenue",
        addressLine2: "G-6/3, Islamabad, Pakistan",
        template: "pakistan",
    },

    Bangladesh: {
        addressLine1: "House No. 10, Road No. 62. Gulshan -2",
        addressLine2: "Dhaka 1212, Bangladesh",
        template: "bangladesh",
    },

    Turky: {
        addressLine1: "Embassy of the Republic of Turkey",
        addressLine2: "50-N, Nyaya Marg, Chanakyapuri",
        template: "turky",
    },

    Philippines: {
        addressLine1: "Embassy of Sri Lanka in the Philippines",
        addressLine2: "Unit 1601, 16th Floor, The World Center, 330 Sen. Gil Puyat Avenue, Makati City, Philippines",
        template: "philippines",
    }
};
