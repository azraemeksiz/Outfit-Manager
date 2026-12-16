<script lang="ts">
  /** Simple line icons in the colour of the text around them (drawn for this app; the gear is from Feather icons). */
  export let name:
    | 'home' | 'closet' | 'suggest' | 'outfits' | 'plan' | 'settings'
    | 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm' | 'umbrella' | 'basket' | 'hanger';
  export let size = 22;
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#if name === 'home'}
    <path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /><path d="M10 20v-5h4v5" />
  {:else if name === 'closet'}
    <path d="M12 7a2 2 0 1 1 2-2" /><path d="M12 7v1.5L3 15h18l-9-6.5" /><path d="M5 15v4h14v-4" />
  {:else if name === 'suggest'}
    <path d="M8 4 4 7l2 3 2-1v11h8V9l2 1 2-3-4-3" /><path d="M8 4c.8 1.5 2.2 2 4 2s3.2-.5 4-2" />
  {:else if name === 'outfits'}
    <rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" />
  {:else if name === 'plan'}
    <rect x="4" y="5" width="16" height="15" rx="1.5" /><path d="M4 10h16M9 3v4M15 3v4" />
  {:else if name === 'settings'}
    <!-- gear from Feather icons (MIT licence) -->
    <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
  {:else if name === 'clear'}
    <circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
  {:else if name === 'cloudy'}
    <path d="M7 18h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 18z" />
  {:else if name === 'fog'}
    <path d="M7 13h10a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.3A3 3 0 0 0 7 13z" /><path d="M4 17h16M7 20.5h10" />
  {:else if name === 'rain'}
    <path d="M7 15h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 15z" /><path d="M9 18l-1 2M13 18l-1 2M17 18l-1 2" />
  {:else if name === 'snow'}
    <path d="M7 15h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 15z" /><path d="M9 19h.01M12 20h.01M15 19h.01" />
  {:else if name === 'storm'}
    <path d="M7 15h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 15z" /><path d="m12 15-2 4h3l-1 3" />
  {:else if name === 'umbrella'}
    <path d="M3 12a9 9 0 0 1 18 0z" /><path d="M12 12v6a2 2 0 0 0 4 0" />
  {:else if name === 'hanger'}
    <path d="M12 9.5c0-1.2 1.8-1.4 1.8-3a1.8 1.8 0 0 0-3.5-.6" /><path d="M12 9.5 3 16h18z" />
  {:else if name === 'basket'}
    <path d="M4 10h16l-1.5 9h-13z" /><path d="M8 10l3-5M16 10l-3-5" />
  {/if}
</svg>
