import { createContext, useContext } from "react";

export const reviewerTourQuery = "?guide=reviewer";
export const reviewerPayoutGuide = "reviewer-payout";
export const reviewerTourSeenKey = "won:reviewer-tour:seen";

export function reviewerGuideReturn(target: unknown) {
  if (typeof target !== "string") return undefined;
  const [path, search] = target.split("?", 2);
  const guide = new URLSearchParams(search).get("guide");
  if (
    (path === "/offerings" && guide === "wo101") ||
    (path === "/distribution-payouts" &&
      (guide === "wo404" || guide === reviewerPayoutGuide)) ||
    (path === "/dashboard" && guide === reviewerPayoutGuide)
  ) {
    return target;
  }
  return undefined;
}

export function reviewerPayoutPath(params: URLSearchParams) {
  const query = new URLSearchParams({ guide: reviewerPayoutGuide });
  const bundle = params.get("bundle");
  if (bundle === "21" || bundle === "22") query.set("bundle", bundle);
  return `/distribution-payouts?${query}`;
}

type ReviewerTourState = {
  publishing: boolean;
};

export const ReviewerTourContext = createContext<ReviewerTourState>({
  publishing: false,
});

export const useReviewerTour = () => useContext(ReviewerTourContext);
