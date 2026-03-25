export interface ZennArticle {
  id: number;
  title: string;
  liked_count: number;
  bookmarked_count: number;
  published_at: string;
  path: string;
  emoji: string;
}

export interface ZennBook {
  id: number;
  title: string;
  slug: string;
  published_at: string;
  liked_count: number;
  path: string;
  emoji: string;
  book_type: string;
  reading_time: number;
}
