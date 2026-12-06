export const domesticStocks = [
  {
    id: "005930",
    name: "삼성전자",
    change: -0.7,
    price: "214,000원",
    logo: "samsung",
    volumeRank: 1,
  },
  {
    id: "000660",
    name: "SK하이닉스",
    change: 1.02,
    price: "1,290,000원",
    logo: "sk",
    volumeRank: 2,
  },
  {
    id: "316140",
    name: "우리금융지주",
    change: -2.49,
    price: "29,350원",
    logo: "woori",
    volumeRank: 5,
  },
  {
    id: "009150",
    name: "삼성전기",
    change: -0.36,
    price: "1,118,000원",
    logo: "samsung",
    volumeRank: 4,
  },
  {
    id: "034020",
    name: "두산에너빌리티",
    change: -2.86,
    price: "57,700원",
    logo: "doosan",
    volumeRank: 3,
  },
];

export const overseasStocks = [
  {
    id: "TSLA",
    name: "테슬라",
    change: 5.52,
    price: "$392.77",
    logo: "tesla",
    volumeRank: 1,
  },
  {
    id: "NBIS",
    name: "네비우스 그룹",
    change: -3.39,
    price: "$102.18",
    logo: "nebius",
    volumeRank: 3,
  },
  {
    id: "NVDA",
    name: "엔비디아",
    change: 2.15,
    price: "$186.26",
    logo: "nvidia",
    volumeRank: 2,
  },
  {
    id: "AAPL",
    name: "애플",
    change: 0.84,
    price: "$247.45",
    logo: "apple",
    volumeRank: 4,
  },
  {
    id: "MSFT",
    name: "마이크로소프트",
    change: -0.52,
    price: "$513.58",
    logo: "microsoft",
    volumeRank: 5,
  },
];

export const initialRecentStocks = [
  { id: "NBIS", name: "네비우스 그룹", change: -3.31 },
  { id: "005930", name: "삼성전자", change: -0.7 },
  { id: "TSLA", name: "테슬라", change: 5.52 },
];

export type Stock = (typeof domesticStocks)[number];
export type RecentStock = (typeof initialRecentStocks)[number];

export function sortStocks(stocks: Stock[], filter: string) {
  const sorted = [...stocks];
  if (filter === "상승률" || filter === "상승언급")
    return sorted.sort((a, b) => b.change - a.change);
  if (filter === "하락률") return sorted.sort((a, b) => a.change - b.change);
  if (filter === "거래금액" || filter === "거래량")
    return sorted.sort((a, b) => a.volumeRank - b.volumeRank);
  return sorted;
}
