type AnnualBudget = {
  net: number;
  gross: number;
  openingCash: number;
  pdf: number;
  page: number;
  cashPage: number;
  incomePage: number;
  grossPage?: number;
};

// Annual proposal totals for titles I–II, excluding the separate savings line.
// In 2022 the published comparable total excludes 29 million already booked
// in previous years. The 2022 account reports no outflow on that chapter (1.29).
export const senatoAnnualBudgets: Readonly<Partial<Record<number, AnnualBudget>>> = {
  2015: {
    net: 540_500_000,
    gross: 562_300_000,
    openingCash: 13_155_146,
    pdf: 935006,
    page: 25,
    cashPage: 15,
    incomePage: 16,
  },
  2016: {
    net: 540_000_000,
    gross: 562_000_000,
    openingCash: 12_355_146,
    pdf: 983154,
    page: 27,
    cashPage: 17,
    incomePage: 18,
  },
  2017: {
    net: 539_500_000,
    gross: 562_800_000,
    openingCash: 16_555_146,
    pdf: 1039758,
    page: 25,
    cashPage: 15,
    incomePage: 16,
  },
  2018: {
    net: 539_000_000,
    gross: 551_000_000,
    openingCash: 14_640_146,
    pdf: 1084085,
    page: 23,
    cashPage: 13,
    incomePage: 14,
  },
  2019: {
    net: 544_000_000,
    gross: 556_000_000,
    openingCash: 25_105_146,
    pdf: 1126943,
    page: 23,
    cashPage: 13,
    incomePage: 14,
  },
  2020: {
    net: 544_000_000,
    gross: 556_000_000,
    openingCash: 21_060_146,
    pdf: 1187063,
    page: 23,
    cashPage: 13,
    incomePage: 14,
  },
  2021: {
    net: 544_000_000,
    gross: 556_000_000,
    openingCash: 21_060_146,
    pdf: 1329493,
    page: 21,
    cashPage: 13,
    incomePage: 14,
  },
  2022: {
    net: 556_000_000,
    gross: 585_000_000,
    openingCash: 50_060_146,
    pdf: 1358953,
    page: 21,
    cashPage: 13,
    incomePage: 14,
  },
  2023: {
    net: 575_000_000,
    gross: 585_000_000,
    openingCash: 50_060_146,
    pdf: 1391469,
    page: 7,
    cashPage: 11,
    incomePage: 12,
    grossPage: 19,
  },
  2024: {
    net: 575_000_000,
    gross: 585_000_000,
    openingCash: 50_060_146,
    pdf: 1435882,
    page: 19,
    cashPage: 11,
    incomePage: 12,
  },
  2025: {
    net: 575_000_000,
    gross: 585_000_000,
    openingCash: 50_060_146,
    pdf: 1487095,
    page: 18,
    cashPage: 11,
    incomePage: 12,
  },
};
