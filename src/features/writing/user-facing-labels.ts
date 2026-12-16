export const USER_NOUN = {
  singular: "island",
  plural: "islands",
  singularTitle: "Island",
  pluralTitle: "Islands",
  indefinite: "an island",
  indefiniteTitle: "An island",
} as const;
const { singular, plural, indefinite } = USER_NOUN;
export const LABELS = {
  gated: { title: "Restricted" },
  downloadWritings: "Download writings",
  preparingDownload: "Preparing download…",
  downloadFailed: "Your writings could not be downloaded. Please try again.",
  preview: {
    title: "Preview",
    nextRecommendation: `Next recommended ${plural}`,
    previousRecommendation: `Previous recommended ${plural}`,
    holds: `This ${singular} holds`,
    words: (count: number) => (count === 1 ? "word" : "words"),
    and: "and",
    of: "of",
  },
  audio: {
    comingSoon: "Coming soon",
    name: "Whisper",
    description: "A recording in your own voice",
    replace: "Replace Whisper",
    title: "Name (optional)",
    listen: "Listen",
    play: "Play Whisper",
    pause: "Pause Whisper",
    seek: "Playback position",
    volume: "Volume",
    close: "Close Whisper",
    loading: "Loading…",
    preparing: "Preparing Whisper…",
    uploading: "Uploading Whisper…",
    failed: "This Whisper couldn’t play. Try again.",
    invalid: "Choose M4A (AAC), MP3, or PCM WAV audio.",
    undecodable:
      "This recording couldn’t be read. Export it as M4A (AAC) or MP3 and try again.",
    removed: "That Whisper is no longer in the writing.",
    unavailable: "Whisper is not available for this account.",
  },
  trashPublished: "Remove the published version first.",
  trashOpenPublication: "Publication settings",
  trashRetention: "This permanently deletes the local draft.",
  trashMove: "Delete permanently",
  trashConfirm: (title: string) => `Delete “${title}”?`,
  trashSaveFirst: "Your changes will be saved before deletion.",
  imageTooLarge: (bytes: number) =>
    `Choose a media file up to ${bytes / 1024 ** 2} MiB.`,
  mediaLimitReached: (bytes: number) =>
    `This ${singular} can hold up to ${bytes / 1024 ** 2} MiB of media. Remove or replace some media to add more.`,
  imageCopyFailed: "This media could not be copied. Try pasting again.",
  imageUnavailable:
    "This media is no longer available. Add it again from your device.",
  mediaRestoring: "Restoring media…",
  connections: "Connections",
  hideConnections: "Hide connections",
  showConnections: "Show connections",
  bodyPlaceholder: "Write a thought…",
  missingTarget: `Missing ${singular}`,
  openList: "☰ In this world",
  openListAria: "Open what's in this world",
  browseList: `Browse ${plural}`,
  create: `New ${singular}`,
  /** Bare on purpose: the field sits in the sidebar's flow, where what it
   *  searches is already evident — the list right under it. */
  search: "Search",
  searchLoading: "Loading search…",
  readerConnectionsLoading: "Loading connections…",
  readerIndexLoading: `Loading ${plural}…`,
  readerIndexUnavailable: `The ${singular} list is unavailable.`,
  searchFailed: "Search could not load.",
  retry: "Try again",
  /** Stands in for a missing title — the saved value and the placeholder. */
  untitled: `Untitled ${singular}`,
  /** The ⌘F bar's placeholder and accessible name: find scoped to the open
   *  note, which is what the keystroke means here. */
  findInNote: `Find in this ${singular}`,
  emptyState: `Select or create ${indefinite}.`,
  publishAria: `Publish ${singular}`,
  /** The header button that summons the heading outline, and the panel's
   *  own small title. Bare thing-word: the flow already
   *  says which note it outlines. */
  outline: "Structure",
  noHeadings: "No headings match.",
  /** The one Connect surface searches the world's contents first. */
  connectTargetPlaceholder: `Find ${indefinite} or heading in your world`,
  connectNoTargets: `No ${plural} or headings match.`,
  connectWholeNote: `Whole ${singular}`,
  connectOutsideWorld: "Not in your world? Add a web address",
  connectBackToWorld: "Back to your world",
  connectHint: "Type [[ to connect across your world",
  connectText: "Connection text",
  connectUpdate: "Update",
  connectRemove: "Remove",
  connectCancel: "Cancel",
  connectAttachWeb: "Attach web address",
  /** The graph legend's two worlds. */
  graphSelf: `This ${singular}`,
  graphOthers: `Other ${plural}`,
  graphMissing: "Missing",
  /** A connection the system read off a hyperlink rather than one the writer
   *  made between two headings. Shown on its card so the missing remove
   *  reads as a rule rather than an omission. */
  linkDerived: "From a link",
  /** The title/heading marker's accessible name; its visible face is "⟂ n". */
  headingConnectionsAria: "Show connections here",
  /** The heading's hover affordance and its brief success state. */
  copyHeadingLink: "Copy link to this heading",
  headingLinkCopied: "Link copied",
  /** The marker popover's accessible name. */
  headingConnectionsTitle: "Connections here",
  /** Group header for connections whose other ends are in the open note. */
  headingConnectionsThisNote: `This ${singular}`,
  /** A connection whose other end is the writing rather than one heading. */
  headingConnectionsWholeNote: `Whole ${singular}`,
  /** The toolbar's one action for destinations within or outside the world. */
  connect: "Connect",
  /** The narrow toolbar's overflow button, holding every editor action that
   *  the outline does not cover. */
  moreActions: "More actions",
  media: "Media",
  moveBlock: "Move block",
  insert: "Insert",
  insertMath: "Math",
  insertTable: "Table",
  insertDiagram: "Diagram",
  pasteMarkdown: "Paste Markdown",
  mediaChooser: "Add media",
  mediaImage: "Picture",
  mediaImageDescription: "Images and videos",
  embeds: "Embeds",
  embedChooser: "Add embed",
  embedCloseChooser: "Close embed chooser",
  mediaCover: "Cover",
  mediaReplaceCover: "Replace cover",
  mediaCoverDescription: "A lead image above the title",
  mediaInline: "In the writing",
  mediaInlineDescription: "Place picture at the cursor",
  mediaSingle: "Single image or video",
  mediaSingleDescription: "One figure at the cursor",
  mediaCarousel: "Carousel",
  mediaCarouselDescription: "Several images in one scrollable sequence",
  mediaCombineImages: "Combine adjacent images",
  mediaCombineImagesDescription: "Turn this image run into one carousel",
  mediaBack: "Back",
  mediaCloseChooser: "Close media chooser",
  mediaAddImages: "Add images",
  mediaSeparateImages: "Separate",
  mediaCarouselTitle: (count: number) =>
    `Carousel · ${count} ${count === 1 ? "image" : "images"}`,
  mediaEditImage: (index: number) => `Edit image ${index}`,
  mediaAltText: "Alt text",
  mediaCaption: "Caption",
  mediaAddCaption: "Add caption",
  mediaEdit: (name = "image") => `Edit ${name}`,
  mediaActions: "Media actions",
  mediaActionLabel: "Action label",
  mediaMoveLeft: "Move left",
  mediaMoveRight: "Move right",
  mediaRemoveImage: "Remove image",
  mediaLoadingImage: "Loading image...",
  mediaImageUnavailable: "Image unavailable",
  imageCarousel: "Image carousel",
  carouselImages: "Carousel images",
  previousImage: "Previous image",
  nextImage: "Next image",
  /** Accessible name and tooltip of the icon-only disclosure under a block
   *  equation that carries a working — the fuller derivation behind the
   *  equation. One stable phrase: native <summary> semantics announce open
   *  and closed. Never visible text. */
  workingToggleAria: "The working",
  /** The equation card's disclosure; opens the working field. */
  addWorking: "Add working",
  /** Caption over the card's working field — the one place the author is
   *  told what the derivation-steps icon means. */
  workingCaption: "The work behind this math",
  /** The editor's icon button under an equation with a working; it reopens
   *  the card where the working is edited. */
  editWorkingAria: "Edit the working",
  resetGraph: "Reset graph arrangement",
  graphLayoutPending: "Saved. The public panel update is pending.",
  expandGraph: "Expand graph",
  closeGraph: "Close graph",
  saveConflict: `This ${singular} changed elsewhere. Reload the latest version before saving again.`,
  switchBlocked: `Resolve the current save state before switching ${plural}.`,
} as const;

export const restorePanelLabels = (_alternate: boolean) => ({
  title: LABELS.showConnections,
  label: LABELS.connections,
});
