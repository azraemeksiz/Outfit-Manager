<script lang="ts">
  import { trimmedUrl } from './photoCrop';

  /**
   * An outfit laid out on a white square board (2026-12-15), close together like a collage: the top above the bottom
   * (or a dress) on the left, the jacket or coat on the right, the shoes at the bottom right. The pictures are trimmed
   * (no empty border), so every piece fills its place. Without a jacket the clothes move to the middle.
   */
  type Piece = { id: number; name: string; category: string; photo_url?: string | null; selected_color?: string | null };
  export let items: Piece[] = [];
  /** Without border and padding (the small calendar days). */
  export let bare = false;

  type Box = { left: number; top: number; width: number; height: number; z: number };
  const WITH_JACKET: Record<string, Box> = {
    top: { left: 4, top: 3, width: 52, height: 44, z: 3 },
    bottom: { left: 10, top: 42, width: 42, height: 55, z: 2 },
    dress: { left: 4, top: 3, width: 50, height: 94, z: 2 },
    outer: { left: 47, top: 3, width: 50, height: 62, z: 1 },
    shoes: { left: 56, top: 68, width: 38, height: 28, z: 4 }
  };
  const NO_JACKET: Record<string, Box> = {
    top: { left: 14, top: 3, width: 56, height: 46, z: 3 },
    bottom: { left: 20, top: 44, width: 44, height: 53, z: 2 },
    dress: { left: 12, top: 3, width: 56, height: 94, z: 2 },
    outer: WITH_JACKET.outer,
    shoes: { left: 62, top: 66, width: 34, height: 30, z: 4 }
  };

  $: find = (category: string) => items.find((i) => i.category === category);
  $: dress = find('dress');
  $: outer = find('outerwear');
  $: layout = outer ? WITH_JACKET : NO_JACKET;
  $: placed = (
    [
      ['top', dress ? undefined : find('top')],
      ['bottom', dress ? undefined : find('bottom')],
      ['dress', dress],
      ['outer', outer],
      ['shoes', find('shoes')]
    ] as [string, Piece | undefined][]
  ).filter((p): p is [string, Piece] => !!p[1]);
</script>

<div class="board relative aspect-square w-full bg-white {bare ? '' : 'border border-gray-200 rounded-lg'}" class:has-dress={!!dress}>
  {#each placed as [area, piece] (area)}
    {@const box = layout[area]}
    <div
      class="absolute flex items-center justify-center"
      data-area={area}
      style="left: {box.left}%; top: {box.top}%; width: {box.width}%; height: {box.height}%; z-index: {box.z};"
    >
      {#if piece.photo_url}
        <img
          src={trimmedUrl(piece.photo_url)}
          alt={piece.name}
          class="max-w-full max-h-full object-contain"
          loading="lazy"
          on:error={(e) => {
            // the trimmed picture could not be made: show the original
            const img = e.currentTarget as HTMLImageElement;
            if (piece.photo_url && img.src !== piece.photo_url) img.src = piece.photo_url;
          }}
        />
      {:else}
        <div class="w-4/5 h-4/5 rounded-md" style="background-color: {piece.selected_color || '#e5e7eb'}" title={piece.name}></div>
      {/if}
    </div>
  {/each}
</div>
