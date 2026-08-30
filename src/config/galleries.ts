export interface GalleryConfig {
  path: string;
  navLabel: string;
  title: string;
  description: string;
  count: number;
}

export const GALLERIES: GalleryConfig[] = [
  {
    path: "/",
    navLabel: "A dozen images",
    title: "A dozen images",
    description:
      "12 photos with real, mixed aspect ratios from the Picsum API.",
    count: 12,
  },
  {
    path: "/thousand",
    navLabel: "1000+ images",
    title: "1000+ images",
    description:
      "Same component, same code path — only a constant-size DOM window is ever mounted, so this scales the same as the gallery above.",
    count: 1000,
  },
];
