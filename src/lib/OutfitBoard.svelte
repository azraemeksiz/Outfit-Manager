<script lang="ts">
  /**
   * An outfit laid out on a white square board (2026-12-15): the top above the bottom (or a dress over both) on the
   * left, the jacket or coat on the right, the shoes at the bottom right. Missing pieces leave their place empty.
   */
  type Piece = { id: number; name: string; category: string; photo_url?: string | null; selected_color?: string | null };
  export let items: Piece[] = [];

  $: find = (category: string) => items.find((i) => i.category === category);
  $: top = find('top');
  $: bottom = find('bottom');
  $: dress = find('dress');
  $: outer = find('outerwear');
  $: shoes = find('shoes');
</script>

<div class="board aspect-square w-full bg-white border border-gray-200 rounded-lg p-3" class:has-dress={!!dress}>
  {#each [['top', dress ? null : top], ['bottom', dress ? null : bottom], ['dress', dress], ['outer', outer], ['shoes', shoes]] as [area, piece]}
    {#if piece && typeof piece === 'object'}
      <div class="slot" style="grid-area: {area}">
        {#if piece.photo_url}
          <img src={piece.photo_url} alt={piece.name} class="w-full h-full object-contain" />
        {:else}
          <div class="w-3/4 h-3/4 rounded-md" style="background-color: {piece.selected_color || '#e5e7eb'}" title={piece.name}></div>
        {/if}
      </div>
    {/if}
  {/each}
</div>

<style>
  .board {
    display: grid;
    grid-template-columns: 3fr 2fr;
    grid-template-rows: 1fr 1fr 1fr;
    grid-template-areas:
      'top outer'
      'bottom outer'
      'bottom shoes';
    gap: 6px;
  }
  .board.has-dress {
    grid-template-areas:
      'dress outer'
      'dress outer'
      'dress shoes';
  }
  .slot {
    min-width: 0;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
</style>
