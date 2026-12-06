const refArt = (source: string, box: number[]) => ({
  source,
  sourceWidth: 1206,
  sourceHeight: 2622,
  box,
});

const productArt = (page: number, box: number[]) =>
  refArt(`products-${page}`, box);

const artwork: Partial<
  Record<
    string,
    {
      source: string;
      box: number[];
      sourceWidth?: number;
      sourceHeight?: number;
    }
  >
> = {
  bond: productArt(1, [66, 1185, 228, 228]),
  rp: productArt(1, [348, 1185, 228, 228]),
  fund: productArt(1, [630, 1185, 228, 228]),
  pension: productArt(1, [912, 1185, 228, 228]),
  irp: productArt(1, [66, 1557, 228, 228]),
  cma: productArt(1, [348, 1557, 228, 228]),
  isa: productArt(1, [630, 1557, 228, 228]),
  deposit: productArt(1, [912, 1557, 228, 228]),
  travelCard: productArt(1, [858, 624, 237, 224]),
  building: productArt(2, [120, 1156, 120, 120]),
  bondGuide: productArt(3, [180, 1240, 154, 141]),
  rpGuide: productArt(3, [842, 1238, 142, 144]),
  isaPlan: productArt(4, [881, 733, 205, 191]),
  pensionPlan: productArt(4, [881, 1021, 205, 199]),
  irpPlan: productArt(4, [881, 1330, 205, 191]),
  recipe: productArt(4, [863, 1700, 237, 240]),
  pb: productArt(4, [77, 2180, 82, 82]),
  wallet: { source: "my", box: [778, 368, 181, 129] },
  robot: { source: "discover", box: [745, 1918, 232, 198] },
  newsMarket: { source: "stock-news", box: [808, 1235, 220, 220] },
  newsFund: { source: "stock-news", box: [808, 1545, 220, 220] },
  newsNorway: { source: "stock-news", box: [808, 1851, 220, 220] },
  indicatorOrion: {
    source: "stock-long",
    sourceHeight: 6450,
    box: [63, 2772, 110, 110],
  },
  indicatorSl: {
    source: "stock-long",
    sourceHeight: 6450,
    box: [63, 2942, 110, 110],
  },
  indicatorMobis: {
    source: "stock-long",
    sourceHeight: 6450,
    box: [63, 3112, 110, 110],
  },
  indicatorAutoever: {
    source: "stock-long",
    sourceHeight: 6450,
    box: [63, 3282, 110, 110],
  },
  indicatorSamsung: {
    source: "stock-long",
    sourceHeight: 6450,
    box: [63, 3452, 110, 110],
  },
  indicatorRobot: {
    source: "stock-long",
    sourceHeight: 6450,
    box: [108, 2604, 66, 65],
  },
  scanEmpty: {
    source: "stock-long",
    sourceHeight: 6450,
    box: [435, 4395, 216, 255],
  },
  marketHeadline: refArt("market-overview", [843, 1419, 240, 240]),
  weekEmpty: refArt("market-week", [485, 2062, 230, 254]),
  certWon: refArt("login-methods", [109, 1317, 86, 89]),
  certPin: refArt("login-methods", [109, 1506, 86, 89]),
  certFinance: refArt("login-methods", [109, 1698, 86, 89]),
  certCloud: refArt("login-methods", [109, 1886, 86, 89]),
  certJoint: refArt("login-methods", [109, 2075, 86, 89]),
  samsung: { source: "discover", box: [177, 795, 109, 109] },
  sk: { source: "discover", box: [177, 966, 109, 109] },
  woori: { source: "discover", box: [177, 1137, 109, 109] },
  doosan: { source: "discover", box: [177, 1475, 109, 109] },
  tesla: { source: "my", box: [72, 1913, 109, 109] },
  kr: { source: "discover", box: [801, 502, 65, 50] },
  us: { source: "my", box: [940, 1619, 70, 50] },
};

const letterLogos: Partial<Record<string, string>> = {
  nebius: "N",
  nvidia: "N",
  apple: "●",
  microsoft: "M",
};

export function Artwork({
  name,
  className = "",
  label,
}: {
  name: string;
  className?: string;
  label?: string;
}) {
  const asset = artwork[name];
  if (name === "apple")
    return (
      <img
        className={`artwork-img ${className}`}
        src={`${import.meta.env.BASE_URL}images/apple-logo.png`}
        alt=""
        aria-hidden="true"
      />
    );
  if (!asset)
    return (
      <span
        className={`letter-logo logo-${name} ${className}`}
        aria-hidden="true"
      >
        {letterLogos[name] || name.slice(0, 1)}
      </span>
    );
  return (
    <svg
      viewBox={asset.box.join(" ")}
      className={`artwork ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <image
        href={`${import.meta.env.BASE_URL}references/${asset.source}.png`}
        width={asset.sourceWidth || 1080}
        height={asset.sourceHeight || 2340}
      />
    </svg>
  );
}
