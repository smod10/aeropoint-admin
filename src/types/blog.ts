export type BlogStatus = 'Draft' | 'Published' | 'Archived';
export type BlogPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  coverImage: string;
  coverAlt: string;
  category: string;
  tags: string[];
  author: string;
  publishDate: string;
  status: BlogStatus;
  seoTitle: string;
  seoDescription: string;
  publishedSlugs: string[];
  isSeed?: boolean;
};
