import { hasText, useOrderedPersons, usePersonImageMap } from '@bypass/shared';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Combobox,
  ComboboxChips,
  ComboboxChip,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxItem,
  ComboboxList,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Switch,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@bypass/ui';
import { UserWarning03Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { type Ref, useImperativeHandle, useRef, useState } from 'react';

interface IOptionData {
  label: string;
  value: string;
  image: string;
}

interface PersonSelectProps {
  value: string[];
  onChange: (value: string[]) => void;
}

interface AvatarWithPreviewProps {
  person: IOptionData;
}

function AvatarWithPreview({ person }: AvatarWithPreviewProps) {
  return (
    <HoverCard>
      <HoverCardTrigger delay={0} closeDelay={0}>
        <Avatar
          size="sm"
          className="size-6!"
          data-testid={`person-avatar-${person.label}`}
        >
          <AvatarImage src={person.image} alt={person.label} />
          <AvatarFallback>
            <HugeiconsIcon icon={UserWarning03Icon} className="size-3" />
          </AvatarFallback>
        </Avatar>
      </HoverCardTrigger>
      <HoverCardContent
        side="top"
        align="center"
        sideOffset={4}
        className="z-50 size-auto rounded-full p-0.5"
        data-testid={`person-avatar-preview-${person.value}`}
      >
        <Tooltip>
          <TooltipTrigger className="flex items-center justify-center">
            <Avatar className="size-20">
              <AvatarImage src={person.image} alt={person.label} />
              <AvatarFallback>
                <HugeiconsIcon icon={UserWarning03Icon} className="size-6" />
              </AvatarFallback>
            </Avatar>
          </TooltipTrigger>
          <TooltipContent side="right">{person.label}</TooltipContent>
        </Tooltip>
      </HoverCardContent>
    </HoverCard>
  );
}

interface PersonOptionsProps {
  persons: IOptionData[];
  ref: Ref<(index: number) => void>;
}

function PersonOptions({ persons, ref }: PersonOptionsProps) {
  const listRef = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: persons.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => 32,
    overscan: 4,
    paddingStart: 8,
    paddingEnd: 8,
    scrollPaddingStart: 8,
    scrollPaddingEnd: 8,
    getItemKey: (index) => persons[index].value,
  });
  useImperativeHandle(ref, () => virtualizer.scrollToIndex, [virtualizer]);

  return (
    <ComboboxList ref={listRef} className="max-h-60 py-0">
      <div
        className="relative h-(--virtual-height)"
        style={{ '--virtual-height': `${virtualizer.getTotalSize()}px` }}
      >
        {virtualizer.getVirtualItems().map(({ index, key, start, size }) => {
          const person = persons[index];
          return (
            <ComboboxItem
              key={key}
              value={person.value}
              index={index}
              aria-posinset={index + 1}
              aria-setsize={persons.length}
              className="absolute top-(--row-start) h-(--row-height)"
              style={{
                '--row-start': `${start}px`,
                '--row-height': `${size}px`,
              }}
            >
              <AvatarWithPreview person={person} />
              <span className="truncate">{person.label}</span>
            </ComboboxItem>
          );
        })}
      </div>
    </ComboboxList>
  );
}

function PersonSelect({ value, onChange }: PersonSelectProps) {
  const [orderByRecency, setOrderByRecency] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const scrollToIndex = useRef<(index: number) => void>(null);
  const [anchorEl, setAnchorEl] = useState<HTMLDivElement | null>(null);
  const { data: persons } = useOrderedPersons(orderByRecency);
  const imageUrls = usePersonImageMap(persons.map(({ uid }) => uid));

  const personList = persons.map<IOptionData>(({ name, uid }) => ({
    label: name,
    value: uid,
    image: imageUrls[uid] ?? '',
  }));

  const selectedPersons = personList.filter((p) => value.includes(p.value));

  const filteredPersonList = searchQuery.trim()
    ? personList.filter((person) => hasText(searchQuery, person.label))
    : personList;

  const hasResults = filteredPersonList.length > 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Tagged Persons</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Sort by recency</span>
          <Switch
            checked={orderByRecency}
            size="sm"
            aria-label="Sort by recency"
            data-testid="recency-switch"
            onCheckedChange={(checked) => {
              setOrderByRecency(checked);
              scrollToIndex.current?.(0);
            }}
          />
        </div>
      </div>
      <div ref={setAnchorEl} className="w-full">
        <Combobox
          multiple
          virtualized
          items={filteredPersonList.map((person) => person.value)}
          filter={null}
          inputValue={searchQuery}
          onInputValueChange={(query) => {
            setSearchQuery(query);
            scrollToIndex.current?.(0);
          }}
          onItemHighlighted={(_, { index, reason }) => {
            if (reason !== 'pointer' && index >= 0) {
              scrollToIndex.current?.(index);
            }
          }}
          value={value}
          onValueChange={onChange}
        >
          <ComboboxChips className="w-full" data-testid="person-select">
            {/* TODO: Remove the wrapper once TanStack Redact stops detaching the focused input when chips are added before it; the lost focus lets Escape close the dialog (#4420). */}
            <div className="contents">
              {selectedPersons.map((person) => (
                <ComboboxChip
                  key={person.value}
                  data-testid={`person-chip-${person.label}`}
                >
                  <div className="flex items-center gap-1">
                    <Avatar size="sm" className="size-5!">
                      <AvatarImage src={person.image} alt={person.label} />
                      <AvatarFallback>
                        <HugeiconsIcon
                          icon={UserWarning03Icon}
                          className="size-3"
                        />
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate">{person.label}</span>
                  </div>
                </ComboboxChip>
              ))}
            </div>
            <ComboboxChipsInput placeholder="Search persons..." />
          </ComboboxChips>
          <ComboboxContent anchor={anchorEl}>
            {hasResults ? (
              <PersonOptions ref={scrollToIndex} persons={filteredPersonList} />
            ) : (
              <div className="py-2 text-center text-sm text-muted-foreground">
                No persons found
              </div>
            )}
          </ComboboxContent>
        </Combobox>
      </div>
    </div>
  );
}

export default PersonSelect;
