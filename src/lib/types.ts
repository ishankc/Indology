export type ZoomLevel = 0 | 1 | 2 | 3 | 4;

export type Era = "geological" | "ancient" | "colonial";

export type Citation = {
  key: string;
  type: "wikipedia" | "academic";
  url: string;
};

export type ContentNode = {
  id: string;
  title: string;
  start: number;
  end: number;
  parent: string | null;
  era: Era;
  citations: Citation[];
  content: Partial<Record<ZoomLevel, string>>;
};

export type TimelineData = {
  nodes: ContentNode[];
  meta: {
    title: string;
    timeScale: {
      range: [number, number];
      weight: number;
    }[];
  };
};
