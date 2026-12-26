interface RatedProduct {
  customRating?: unknown;
  customReviewCount?: unknown;
}

interface Review {
  rating?: unknown;
  status?: string;
}

export interface ProductRating {
  score: number;
  /** Null when the admin set a rating but nobody has reviewed the piece. */
  count: number | null;
}

/** Combines the admin's starting rating with approved customer reviews; null when there is neither. */
export function getProductRating(product: RatedProduct, reviews: Review[] = []): ProductRating | null {
  const approved = reviews.filter((review) => review.status === "Approved");
  const startScore = Number(product.customRating) || 0;
  const startCount = Number(product.customReviewCount) || 0;
  const reviewSum = approved.reduce((sum, review) => sum + (Number(review.rating) || 0), 0);

  const count = startCount + approved.length || null;
  if (startScore <= 0) {
    return approved.length > 0 ? { score: reviewSum / approved.length, count } : null;
  }
  const startWeight = startCount || 1;
  return {
    score: (startScore * startWeight + reviewSum) / (startWeight + approved.length),
    count,
  };
}
