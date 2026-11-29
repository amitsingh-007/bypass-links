import { ScrollArea } from '@bypass/ui';
import { useElementSize } from '@mantine/hooks';
import { useVirtualizer } from '@tanstack/react-virtual';
import { type ReactNode, useState } from 'react';

import useIsMobile from '../../../hooks/useIsMobile';
import { ScrollButton } from '../../ScrollButton';
import { usePersonImageMap } from '../hooks/usePersonQueries';
import { type IBookmarkWithFolder } from '../interfaces/bookmark';
import { type IPerson } from '../interfaces/persons';
import { getColumnCount } from '../utils';
import BookmarksList from './BookmarksList';

interface Props {
  persons: IPerson[];
  queryString: string;
  scrollButton?: boolean;
  fullscreen: boolean;
  onBookmarkEdit?: (bookmark: IBookmarkWithFolder) => void;
  renderPerson: (person: IPerson, imageUrl: string) => ReactNode;
}

type InnerProps = Props & {
  contentWidth: number;
  scrollElement: HTMLDivElement | null;
  personToOpen: IPerson | undefined;
  personToOpenImage: string;
  imageUrls: Record<string, string>;
};

function PersonsInner({
  persons,
  scrollButton = false,
  fullscreen,
  onBookmarkEdit,
  contentWidth,
  scrollElement,
  personToOpen,
  personToOpenImage,
  imageUrls,
  renderPerson,
}: InnerProps) {
  const isMobile = useIsMobile();
  const columnCount = getColumnCount(isMobile);
  const rowCount = Math.ceil(persons.length / columnCount);
  const columnDimension = contentWidth / columnCount;
  const rowDimension = columnDimension + (isMobile ? 20 : 2);
  // oxlint-disable-next-line react/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    estimateSize: () => rowDimension,
    overscan: 2,
    getScrollElement: () => scrollElement,
  });

  const handleScroll = (itemNumber: number) =>
    rowVirtualizer.scrollToIndex(itemNumber);

  return (
    <>
      {scrollButton && (
        <ScrollButton itemsSize={rowCount} onScroll={handleScroll} />
      )}
      <div
        className="relative h-(--virtual-height) w-full"
        style={{ '--virtual-height': `${rowVirtualizer.getTotalSize()}px` }}
      >
        {rowVirtualizer.getVirtualItems().map((virtualRow) => (
          <div
            key={virtualRow.key}
            className="absolute top-0 left-0 flex h-(--virtual-row-height) w-full translate-y-(--virtual-row-start)"
            style={{
              '--virtual-row-height': `${virtualRow.size}px`,
              '--virtual-row-start': `${virtualRow.start}px`,
            }}
          >
            {Array.from({ length: columnCount }, (_, columnIndex) => {
              const personIndex = virtualRow.index * columnCount + columnIndex;
              if (personIndex >= persons.length) {
                return null;
              }
              const person = persons[personIndex];

              return (
                <div
                  key={person.uid}
                  className="w-(--column-width)"
                  style={{ '--column-width': `${columnDimension}px` }}
                >
                  {renderPerson(person, imageUrls[person.uid] ?? '')}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <BookmarksList
        personToOpen={personToOpen}
        imageUrl={personToOpenImage}
        fullscreen={fullscreen}
        onBookmarkEdit={onBookmarkEdit}
      />
    </>
  );
}

function Persons(props: Props) {
  const { persons } = props;
  const { ref: contentRef, width: contentWidth } =
    useElementSize<HTMLDivElement>();
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null
  );
  const openBookmarksList = new URLSearchParams(props.queryString).get(
    'openBookmarksList'
  );
  const personToOpen = persons.find(
    (person) => person.uid === openBookmarksList
  );
  const imageUrls = usePersonImageMap(persons.map(({ uid }) => uid));

  return (
    <ScrollArea viewportRef={setScrollElement} className="size-full">
      {/* pr-2.5 matches the ScrollArea's overlay scrollbar width (w-2.5) */}
      <div className="pr-2.5 pl-1.5">
        {/* Unpadded, because useElementSize measures the border box */}
        <div ref={contentRef}>
          {contentWidth > 0 && (
            <PersonsInner
              {...props}
              contentWidth={contentWidth}
              scrollElement={scrollElement}
              personToOpen={personToOpen}
              personToOpenImage={
                personToOpen ? (imageUrls[personToOpen.uid] ?? '') : ''
              }
              imageUrls={imageUrls}
            />
          )}
        </div>
      </div>
    </ScrollArea>
  );
}

export default Persons;
