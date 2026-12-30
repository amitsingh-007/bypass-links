import {
  Avatar,
  AvatarImage,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@bypass/ui';
import { cn } from '@bypass/ui/lib/utils';
import { BookEditIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState } from 'react';

import { PANEL_WIDTH } from '../../../constants';
import { ROUTES } from '../../../constants/routes';
import { useDynamicContext } from '../../../provider/DynamicContext';
import Bookmark from '../../Bookmarks/components/Bookmark';
import Header from '../../Header';
import useTaggedBookmarks from '../hooks/useTaggedBookmarks';
import { type IBookmarkWithFolder } from '../interfaces/bookmark';
import { type IPerson } from '../interfaces/persons';
import { getFilteredModifiedBookmarks } from '../utils/bookmark';

interface Props {
  personToOpen: IPerson | undefined;
  imageUrl: string;
  fullscreen: boolean;
  /** The edit button renders only when this is supplied. */
  onBookmarkEdit?: (bookmark: IBookmarkWithFolder) => void;
}

function BookmarksList({
  personToOpen,
  imageUrl,
  fullscreen,
  onBookmarkEdit,
}: Props) {
  const { location } = useDynamicContext();
  const { data: bookmarks = [], isLoading } = useTaggedBookmarks(
    personToOpen?.uid
  );
  const [searchText, setSearchText] = useState('');

  const filteredBookmarks = getFilteredModifiedBookmarks(bookmarks, searchText);

  const closeList = () => location.back(ROUTES.PERSONS_PANEL);

  const renderContent = () => (
    <>
      <div className="sticky top-0 z-10 bg-background">
        <Header
          rightContent={
            <div className="contents max-sm:hidden">
              <Avatar>
                <AvatarImage src={imageUrl} alt={personToOpen?.name} />
              </Avatar>
              <Badge
                data-testid="person-bookmark-count-badge"
                className="h-8 max-w-[50%]"
                variant="secondary"
              >{`${personToOpen?.name} (${filteredBookmarks?.length || 0})`}</Badge>
            </div>
          }
          onSearchChange={setSearchText}
          onBackClick={closeList}
        />
      </div>
      {isLoading ? (
        <div
          className="flex h-50 items-center justify-center"
          data-testid="bookmarks-loading"
        >
          <div>Loading bookmarks...</div>
        </div>
      ) : filteredBookmarks.length > 0 ? (
        filteredBookmarks.map((bookmark) => (
          <div
            key={bookmark.url}
            className="relative box-border flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 select-none hover:bg-muted"
            data-testid="bookmark-container"
          >
            {onBookmarkEdit && (
              <Button
                variant="secondary"
                size="icon-sm"
                title="Edit Bookmark"
                data-testid="edit-bookmark-button"
                onClick={() => onBookmarkEdit(bookmark)}
              >
                <HugeiconsIcon icon={BookEditIcon} className="size-3.5" />
              </Button>
            )}
            <div className="min-w-0 flex-1">
              <Bookmark
                id={bookmark.id}
                url={bookmark.url}
                title={bookmark.title}
                taggedPersons={bookmark.taggedPersons}
              />
            </div>
            <Badge
              data-testid="folder-name-badge"
              variant="secondary"
              className="shrink-0"
            >
              {bookmark.parentName}
            </Badge>
          </div>
        ))
      ) : (
        <div className="mt-7.5 text-center" data-testid="no-bookmarks-message">
          No tagged bookmarks found
        </div>
      )}
    </>
  );

  return (
    <Dialog
      open={Boolean(personToOpen)}
      onOpenChange={(open) => !open && closeList()}
    >
      <DialogContent
        data-testid="bookmarks-list-modal"
        className={cn(
          'inset-0! block translate-0! animate-none! overflow-y-auto rounded-none bg-background p-0',
          fullscreen ? 'mx-auto max-w-(--panel-width)!' : 'max-w-none!'
        )}
        style={{ '--panel-width': `${PANEL_WIDTH}px` }}
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle className="sr-only">Bookmarks</DialogTitle>
        </DialogHeader>
        {fullscreen ? (
          renderContent()
        ) : (
          <div className="mx-auto max-w-(--panel-width) px-0">
            {renderContent()}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default BookmarksList;
