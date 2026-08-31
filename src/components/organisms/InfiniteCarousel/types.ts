export interface CarouselItem {
  id: string | number;
  src: string;
  alt?: string;
  width?: number;
  height?: number;
}

export interface InfiniteCarouselProps {
  items: (CarouselItem | undefined)[];
  height: number;
  gap?: number;
  bufferSize?: number;
  className?: string;
  onItemClick?: (item: CarouselItem, index: number) => void;
  onIndicesInView?: (indices: number[]) => void;
}

export interface Slot {
  slotId: number;
  dataIndex: number;
}
