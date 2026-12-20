// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '$lib/cache';
import { mount, tick, unmount } from 'svelte';
import Page from './+page.svelte';

/**
 * Characterisation tests for the Suggest page: they describe what the page does today so that
 * moving its markup into components cannot change the behaviour. Supabase, location and the
 * weather request are replaced by small fakes.
 */

const fake = vi.hoisted(() => ({
  items: [] as Record<string, unknown>[],
  inserts: [] as { table: string; rows: Record<string, unknown>[] }[],
  updates: [] as { table: string; row: Record<string, unknown> }[],
  deletes: [] as string[],
  feedback: [] as Record<string, unknown>[],
  feedbackError: null as { message: string } | null,
  calendar: [] as Record<string, unknown>[],
  todayEntry: null as { id: number } | null,
  profile: { cold_threshold_pref: 15, heat_threshold_pref: 25, light_outerwear_max_pref: null as number | null },
  outfitError: null as { message: string } | null,
  goto: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: fake.goto }));

vi.mock('$lib/supabase', () => {
  const query = (table: string) => {
    let columns = '*';
    const q: Record<string, unknown> = {
      select: (c = '*') => {
        columns = c;
        return q;
      },
      eq: () => q,
      gte: () => q,
      lte: () => q,
      in: () => q,
      delete: () => {
        fake.deletes.push(table);
        return q;
      },
      update: (row: Record<string, unknown>) => {
        fake.updates.push({ table, row });
        return q;
      },
      maybeSingle: () => Promise.resolve({ data: table === 'calendar_entries' ? fake.todayEntry : null, error: null }),
      single: () =>
        Promise.resolve({
          data: table === 'profiles' ? fake.profile : null
        }),
      insert: (rows: Record<string, unknown>[]) => {
        fake.inserts.push({ table, rows });
        const result =
          table === 'outfits'
            ? { data: fake.outfitError ? null : { id: 99 }, error: fake.outfitError }
            : table === 'outfit_feedback'
              ? { data: fake.feedbackError ? null : { id: 7 }, error: fake.feedbackError }
              : { data: null, error: null };
        const promise = Promise.resolve(result) as Promise<unknown> & { select?: () => unknown };
        promise.select = () => ({ single: () => Promise.resolve(result) });
        return promise;
      },
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve({
          data: table === 'items' ? fake.items : table === 'calendar_entries' ? fake.calendar.map(({ is_worn, ...row }) => (columns.includes('is_worn') ? { ...row, is_worn } : row)) : table === 'outfit_feedback' ? fake.feedback : null
        }).then(resolve, reject)
    };
    return q;
  };
  return {
    supabase: {
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }) },
      from: query
    }
  };
});

const piece = (id: number, over: Record<string, unknown>) => ({
  id,
  name: `piece ${id}`,
  status: 'Clean',
  photo_url: null,
  seasons: [],
  occasions: [],
  ...over
});

let app: ReturnType<typeof mount> | null = null;

const buttonWith = (text: string) =>
  [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement;
const lookButtons = () => [...document.querySelectorAll('[aria-label="Look"] button')] as HTMLButtonElement[];
const chooseLook = async (label: string) => {
  const b = lookButtons().find((x) => x.textContent?.trim() === label);
  expect(b, `look "${label}"`).toBeTruthy();
  b!.click();
  await tick();
};
const press = async (text: string) => {
  const b = buttonWith(text);
  expect(b, `button "${text}"`).toBeTruthy();
  b.click();
  await tick();
};
const pageText = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const waitForText = (text: string | RegExp) =>
  vi.waitFor(() => (typeof text === 'string' ? expect(pageText()).toContain(text) : expect(pageText()).toMatch(text)));

/** The points per criterion are behind "Score details" on every card. */
async function showDetails() {
  await waitForText('Outfit 1');
  for (const b of [...document.querySelectorAll('button')].filter((x) => x.textContent?.trim() === 'Score details')) b.click();
  await tick();
}

async function open() {
  app = mount(Page, { target: document.body });
  await waitForText('20°C');
}

beforeEach(() => {
  clearCache(); // every test brings its own weather
  fake.inserts = [];
  fake.updates = [];
  fake.deletes = [];
  fake.feedback = [];
  fake.feedbackError = null;
  fake.todayEntry = null;
  fake.profile = { cold_threshold_pref: 15, heat_threshold_pref: 25, light_outerwear_max_pref: null };
  fake.outfitError = null;
  fake.items = [
    piece(1, { name: 'grey tee', category: 'top', type: 'tshirt', selected_color: '#808080', occasions: ['Casual'] }),
    piece(2, { name: 'black jeans', category: 'bottom', type: 'jeans', selected_color: '#101010', occasions: ['Casual'] })
  ];
  vi.stubGlobal('navigator', {
    geolocation: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 1, longitude: 1 } }) }
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ json: async () => ({ hourly: { apparent_temperature: Array(24).fill(20) } }) }))
  );
});

afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('Suggest page: weather', () => {
  it('shows the forecast temperature as feels-like and mild', async () => {
    await open();
    expect(pageText()).toContain('20°C');
    expect(pageText()).toContain('feels like');
    expect(pageText()).toContain('Mild');
  });

  it('a manual temperature replaces the real weather until it is reset', async () => {
    await open();
    const range = document.querySelector('input[type="range"]') as HTMLInputElement;
    range.value = '5';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    expect(pageText()).toContain('5°C');
    expect(pageText()).toContain('manual');
    expect(pageText()).toContain('Cold');
    await press('Use real weather');
    expect(pageText()).toContain('20°C');
  });

  it('tells the user when the forecast cannot be fetched', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );
    app = mount(Page, { target: document.body });
    await waitForText('Could not fetch weather data.');
    expect(pageText()).toContain('Try again');
  });
});

describe('Suggest page: one list of looks (plan v4; one sideways row since 2026-12-15)', () => {
  const LOOK_LABELS = ['Everyday', 'Formal', 'Night out', 'Sport', 'Streetwear', 'Maximalist'];

  it('offers the six looks in one list, without Any, Party or Work/School', async () => {
    await open();
    expect(lookButtons().map((b) => b.textContent?.trim())).toEqual(LOOK_LABELS);
  });

  it('opens with Everyday selected, and another look can be chosen', async () => {
    await open();
    const checked = () => lookButtons().filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent?.trim());
    expect(checked()).toEqual(['Everyday']);
    await chooseLook('Streetwear');
    expect(checked()).toEqual(['Streetwear']);
  });
});

describe('Suggest page: generating', () => {
  it('lists outfits with a score and a score breakdown', async () => {
    await open();
    await press('Suggest outfits');
    await showDetails();
    for (const part of ['/100', 'Weather', 'Color', 'Pattern', 'Freshness', 'grey tee', 'black jeans']) {
      expect(pageText(), part).toContain(part);
    }
  });

  it('shows the real maxima of the chosen look; every look has its look chip (20)', async () => {
    fake.items = [...fake.items, piece(3, { name: 'grey sweatpants', category: 'bottom', type: 'sweatpants', selected_color: '#808080' })];
    await open();
    // Everyday has a fit preference -> weather 10; the chip is named after the look
    await press('Suggest outfits');
    await showDetails();
    await waitForText(/Everyday \d+\/20/);
    expect(pageText()).toMatch(/Weather \d+\/10/);

    await chooseLook('Streetwear');
    await waitForText(/Streetwear \d+\/20/);
  });

  it('a look only shows what suits it: a T-shirt with jeans is no Night out outfit, and the page says so', async () => {
    await open();
    await chooseLook('Night out');
    await press('Suggest outfits');
    await waitForText('No suitable outfits found.');
    expect(pageText()).toContain('suits Night out');
  });

  it('explains an empty result when the pieces do not suit the look (by type)', async () => {
    await open();
    await chooseLook('Formal');
    await press('Suggest outfits');
    await waitForText('No suitable outfits found.');
    expect(pageText()).toContain('do not suit Formal');
  });
});

describe('Suggest page: the list follows the temperature, the look and the settings', () => {
  const setTemperature = async (value: number) => {
    const range = document.querySelector('input[type="range"]') as HTMLInputElement;
    range.value = String(value);
    range.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
  };
  const closet = () => [
    piece(1, { name: 'grey tee', category: 'top', type: 'longsleeve', selected_color: '#808080', fit: 'regular' }),
    piece(2, { name: 'blue jeans', category: 'bottom', type: 'jeans', selected_color: '#4a6fa5', fit: 'regular' }),
    piece(3, { name: 'grey cardigan', category: 'outerwear', type: 'cardigan', selected_color: '#808080', seasons: ['spring-fall', 'winter'] }),
    piece(4, { name: 'black puffer', category: 'outerwear', type: 'puffer', selected_color: '#111111', seasons: ['winter'] })
  ];

  it('uses the limits from Settings: a coat below 11, a light jacket from 11 up to the saved limit 13', async () => {
    fake.items = closet();
    fake.profile = { cold_threshold_pref: 11, heat_threshold_pref: 25, light_outerwear_max_pref: 13 };
    await open();
    await setTemperature(3);
    await press('Suggest outfits');
    await waitForText('black puffer');
    expect(pageText()).not.toContain('grey cardigan');
    await setTemperature(12);
    await waitForText('grey cardigan');
    await setTemperature(15);
    await vi.waitFor(() => expect(pageText()).not.toContain('grey cardigan'));
  });

  it('without a saved limit the light jacket range is the five degrees above the cold threshold', async () => {
    fake.items = closet();
    fake.profile = { cold_threshold_pref: 11, heat_threshold_pref: 25, light_outerwear_max_pref: null };
    await open();
    await setTemperature(15);
    await press('Suggest outfits');
    await waitForText('grey cardigan');
    await setTemperature(17);
    await vi.waitFor(() => expect(pageText()).not.toContain('grey cardigan'));
  });

  it('replaces the list when the temperature changes, without pressing Generate again', async () => {
    fake.items = closet();
    fake.profile = { cold_threshold_pref: 11, heat_threshold_pref: 25, light_outerwear_max_pref: 13 };
    await open();
    await setTemperature(12);
    await press('Suggest outfits');
    await waitForText('grey cardigan');
    await setTemperature(3);
    await waitForText('black puffer');
    expect(pageText()).not.toContain('grey cardigan');
  });

  it('replaces the list when another look is chosen', async () => {
    fake.items = [...fake.items, piece(3, { name: 'grey sweatpants', category: 'bottom', type: 'sweatpants', selected_color: '#808080' })];
    await open();
    await press('Suggest outfits');
    await showDetails();
    await waitForText(/Everyday \d+\/20/);
    await chooseLook('Streetwear');
    await waitForText(/Streetwear \d+\/20/);
    expect(pageText()).not.toMatch(/Everyday \d+\/20/);
  });

  it('shows nothing before the first Generate', async () => {
    await open();
    await setTemperature(3);
    await chooseLook('Streetwear');
    expect(pageText()).not.toContain('Outfit 1');
  });
});

describe('Suggest page: which pieces count as clean', () => {
  it('a piece without a status counts as clean, as the wardrobe page shows it; dirty and laundry pieces do not', async () => {
    fake.items = [
      piece(1, { name: 'grey tee', category: 'top', type: 'tshirt', selected_color: '#808080', fit: 'regular', status: null }),
      piece(2, { name: 'black jeans', category: 'bottom', type: 'jeans', selected_color: '#101010', fit: 'regular', status: null }),
      piece(3, { name: 'dirty tee', category: 'top', type: 'tshirt', selected_color: '#f5f5f5', fit: 'regular', status: 'Dirty' }),
      piece(4, { name: 'washing jeans', category: 'bottom', type: 'jeans', selected_color: '#4a6fa5', fit: 'regular', status: 'Laundry' })
    ];
    await open();
    await press('Suggest outfits');
    await waitForText('grey tee');
    expect(pageText()).not.toContain('dirty tee');
    expect(pageText()).not.toContain('washing jeans');
  });
});

describe('Suggest page: I wore this today', () => {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  async function generate() {
    await open();
    await press('Suggest outfits');
    await waitForText('Outfit 1');
  }

  it('records the outfit as worn today in one tap', async () => {
    await generate();
    await press('I wore this today');
    await waitForText('Worn today');
    expect(fake.inserts.map((i) => i.table)).toEqual(['outfits', 'calendar_entries', 'outfit_feedback']);
    expect(fake.inserts[1].rows[0]).toMatchObject({ user_id: 'u1', outfit_id: 99, date: today, is_worn: true });
    expect(fake.inserts[2].rows[0]).toMatchObject({ user_id: 'u1', signal: 'worn', look: 'everyday', outfit_key: '1-2' });
    expect(fake.updates).toContainEqual({ table: 'items', row: { last_worn_date: today } });
  });

  it('replaces what was planned for today instead of adding a second entry', async () => {
    fake.todayEntry = { id: 5 };
    await generate();
    await press('I wore this today');
    await waitForText('Worn today');
    expect(fake.inserts.map((i) => i.table)).toEqual(['outfits', 'outfit_feedback']);
    expect(fake.updates).toContainEqual({ table: 'calendar_entries', row: { outfit_id: 99, is_worn: true } });
  });

  it('shows the error and records nothing else when the outfit cannot be saved', async () => {
    fake.outfitError = { message: 'boom' };
    await generate();
    await press('I wore this today');
    await waitForText('boom');
    expect(fake.inserts.map((i) => i.table)).toEqual(['outfits']);
    expect(fake.updates).toEqual([]);
    expect(pageText()).not.toContain('Worn today');
  });
});

describe('Suggest page: I don\'t like this outfit', () => {
  async function generate() {
    await open();
    await press('Suggest outfits');
    await waitForText('Outfit 1');
  }

  it('saves the feedback and takes the outfit away', async () => {
    await generate();
    await press("I don't like this outfit");
    await press('Skip');
    await waitForText("We won't suggest this outfit for the next 30 days");
    expect(fake.inserts.map((i) => i.table)).toEqual(['outfit_feedback']);
    expect(fake.inserts[0].rows[0]).toMatchObject({ user_id: 'u1', signal: 'dislike', look: 'everyday', outfit_key: '1-2' });
    expect(pageText()).not.toContain('grey tee');
  });

  it('can be undone', async () => {
    await generate();
    await press("I don't like this outfit");
    await press('Skip');
    await waitForText("We won't suggest this outfit for the next 30 days");
    await press('Undo');
    await waitForText('grey tee');
    expect(fake.deletes).toEqual(['outfit_feedback']);
  });

  it('a disliked outfit does not come back after loading the page again', async () => {
    fake.feedback = [{ id: 3, signal: 'dislike', look: 'everyday', outfit_key: '1-2', items: [] }];
    await open();
    await press('Suggest outfits');
    await waitForText('No suitable outfits found.');
  });

  it('says what to do when the feedback table is not there yet', async () => {
    fake.feedbackError = { message: 'relation "outfit_feedback" does not exist' };
    await generate();
    await press("I don't like this outfit");
    await press('Skip');
    await waitForText('20261119_outfit_feedback.sql');
    expect(pageText()).toContain('grey tee');
  });
});

describe('Suggest page: add to calendar', () => {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const inDays = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return iso(d);
  };

  async function generateAndOpenModal() {
    await open();
    await press('Suggest outfits');
    await waitForText('Outfit 1');
    await press('Add to Calendar');
    await waitForText('Which day?');
  }

  /** 2026-12-16: the next seven days are one tap each; no emoji, no date field until asked for. */
  it('offers the next seven days as buttons and shows the outfit on its board', async () => {
    await generateAndOpenModal();
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    const days = [...dialog.querySelectorAll('[data-day]')].map((b) => b.getAttribute('data-day'));
    expect(days).toEqual([0, 1, 2, 3, 4, 5, 6].map(inDays));
    expect(dialog.textContent).toContain('Today');
    expect(dialog.textContent).toContain('Tomorrow');
    expect(dialog.querySelector('.board')).toBeTruthy();
    expect(dialog.querySelector('input[type="date"]')).toBeNull();
    expect(/[\u{1F300}-\u{1FAFF}]/u.test(dialog.textContent ?? '')).toBe(false);
  });

  it('closes without saving', async () => {
    await generateAndOpenModal();
    (document.querySelector('[aria-label="Close"]') as HTMLButtonElement).click();
    await tick();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(fake.inserts).toHaveLength(0);
  });

  it('one tap on a day saves the outfit, then the calendar entry for that day, and shows the saved link', async () => {
    await generateAndOpenModal();
    await press('Tomorrow');
    await waitForText('Saved to Calendar');

    expect(fake.inserts.map((i) => i.table)).toEqual(['outfits', 'calendar_entries']);
    const outfit = fake.inserts[0].rows[0] as { user_id: string; name: string; item_list: { id: number }[] };
    expect(outfit.user_id).toBe('u1');
    expect(outfit.name).toMatch(/^Suggested Outfit/);
    expect(outfit.item_list.map((i) => i.id).sort()).toEqual([1, 2]);
    expect(fake.inserts[1].rows[0]).toMatchObject({ user_id: 'u1', outfit_id: 99, is_worn: false, date: inDays(1) });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.querySelector('a[href="/calendar"]')).toBeTruthy();
  });

  it('"Another date" saves the outfit and opens the calendar to choose the day there', async () => {
    await generateAndOpenModal();
    await press('Another date');
    await vi.waitFor(() => expect(fake.goto).toHaveBeenCalledWith('/calendar?assign=99'));
    expect(fake.inserts.map((i) => i.table)).toEqual(['outfits']);
  });

  it('shows the error and saves no calendar entry when the outfit cannot be saved', async () => {
    fake.outfitError = { message: 'boom' };
    await generateAndOpenModal();
    await press('Today');
    await waitForText('boom');
    expect(fake.inserts.map((i) => i.table)).toEqual(['outfits']);
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
  });
});

describe('Suggest page: rain and getting colder (2026-12-14)', () => {
  const forecast = (temps: number[], rain: number[]) =>
    vi.fn(async () => ({ json: async () => ({ hourly: { apparent_temperature: temps, precipitation_probability: rain } }) }));

  beforeEach(() => {
    fake.items = [
      ...fake.items,
      piece(3, { name: 'green raincoat', category: 'outerwear', type: 'raincoat', selected_color: '#2f4f3a', seasons: ['spring-fall'] }),
      piece(4, { name: 'denim jacket', category: 'outerwear', type: 'denim-jacket', selected_color: '#4a6fa5', seasons: ['spring-fall'] })
    ];
  });

  it('rain in the forecast: the page says to take an umbrella and the raincoat is suggested', async () => {
    vi.stubGlobal('fetch', forecast(Array(48).fill(20), Array(48).fill(80)));
    await open();
    expect(pageText()).toContain('Take an umbrella');
    await press('Suggest outfits');
    await waitForText('green raincoat');
    expect(pageText()).not.toContain('denim jacket');
  });

  it('no rain in the forecast: no umbrella, and the user can still say it rains', async () => {
    vi.stubGlobal('fetch', forecast(Array(48).fill(20), Array(48).fill(0)));
    await open();
    expect(pageText()).not.toContain('umbrella');
    const box = document.querySelector('input[type="checkbox"]') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    expect(pageText()).toContain('Rain: take an umbrella');
    expect(pageText()).toContain('(set by you)');
  });

  it('it gets colder later in the day: the page says to take a jacket along', async () => {
    const hour = new Date().getHours();
    fake.profile = { ...fake.profile, light_outerwear_max_pref: 18 };
    const temps = Array(48).fill(20);
    temps[hour + 3] = 16;
    vi.stubGlobal('fetch', forecast(temps, Array(48).fill(0)));
    await open();
    expect(pageText()).toMatch(/It gets colder: 16°C at \d\d:00\. Take a light jacket along\./);
  });
});

describe('Suggest page: why the user does not like an outfit (K2, 2026-12-14)', () => {
  beforeEach(() => {
    fake.items = [
      ...fake.items,
      piece(3, { name: 'white shirt', category: 'top', type: 'shirt', selected_color: '#f5f5f5', occasions: ['Casual'] }),
      piece(5, { name: 'white sneakers', category: 'shoes', type: 'sneakers', selected_color: '#f5f5f5' })
    ];
  });
  async function generate() {
    await open();
    await press('Suggest outfits');
    await waitForText('Outfit 1');
  }

  it('the dislike button asks why, and the reason is saved with it', async () => {
    await generate();
    await press("I don't like this outfit");
    expect(pageText()).toContain("What don't you like?");
    await press('The colours');
    expect(pageText()).toContain('Which colours?');
    await press('All together');
    await waitForText('these colours together are not for you');
    expect(fake.inserts[0].rows[0]).toMatchObject({ signal: 'dislike', reason: 'colours' });
    expect(fake.inserts[0].rows[0]).not.toHaveProperty('colours');
  });

  it('the colours: the user names one, and only that one is saved', async () => {
    await generate();
    await press("I don't like this outfit");
    await press('The colours');
    expect(buttonWith('Done').disabled).toBe(true);
    const swatch = document.querySelector('button[aria-pressed] span[style]')!.closest('button')!;
    const name = swatch.textContent!.trim();
    swatch.click();
    await tick();
    await press('Done');
    await waitForText(`Got it: ${name} is not for you`);
    expect(fake.inserts[0].rows[0]).toMatchObject({ reason: 'colours', colours: [expect.stringMatching(/^#/)] });
  });

  it('not for the weather: the outfit can come back another day', async () => {
    await generate();
    await press("I don't like this outfit");
    await press("Not for today's weather");
    await press('Something else');
    await waitForText('It can come back on another day');
    expect(fake.inserts[0].rows[0]).toMatchObject({ reason: 'weather' });
  });

  it('too cold: saved with the feeling and the temperature; after two such days the app proposes a light jacket limit', async () => {
    fake.profile = { ...fake.profile, light_outerwear_max_pref: 18 };
    fake.feedback = [
      { id: 1, signal: 'dislike', reason: 'weather', feel: 'cold', temperature: 21, look: 'everyday', outfit_key: 'x', items: [], created_at: new Date().toISOString() }
    ];
    await generate();
    await press("I don't like this outfit");
    await press("Not for today's weather");
    await press('Too cold');
    await waitForText('It can come back on another day');
    expect(fake.inserts[0].rows[0]).toMatchObject({ reason: 'weather', feel: 'cold', temperature: 20 });
    await waitForText('2 times you said you would be cold without a jacket. Take a light jacket up to 21°C (now 18°C)?');
    await press('Yes, change it');
    await vi.waitFor(() => expect(fake.updates.some((u) => u.table === 'profiles' && u.row.light_outerwear_max_pref === 21)).toBe(true));
  });

  it('one piece: the user picks it, it is saved and swapped for another right away', async () => {
    await generate();
    const firstTop = pageText().includes('grey tee') ? 'grey tee' : 'white shirt';
    const otherTop = firstTop === 'grey tee' ? 'white shirt' : 'grey tee';
    await press("I don't like this outfit");
    await press('One piece');
    expect(pageText()).toContain("Which piece doesn't go with this outfit?");
    const card = document.querySelector('.space-y-4 > div') as HTMLElement;
    const btn = [...card.querySelectorAll('button')].find((b) => b.textContent?.trim() === firstTop) as HTMLButtonElement;
    btn.click();
    await waitForText(`Swapped ${firstTop} for ${otherTop}`);
    expect(fake.inserts[0].rows[0]).toMatchObject({ signal: 'dislike', reason: 'piece' });
    expect(typeof fake.inserts[0].rows[0].piece_id).toBe('number');
  });

  it('a swap can be undone: the old piece comes back and the saved row is deleted', async () => {
    await generate();
    const firstTop = pageText().includes('grey tee') ? 'grey tee' : 'white shirt';
    const otherTop = firstTop === 'grey tee' ? 'white shirt' : 'grey tee';
    await press("I don't like this outfit");
    await press('One piece');
    const card = document.querySelector('.space-y-4 > div') as HTMLElement;
    ([...card.querySelectorAll('button')].find((b) => b.textContent?.trim() === firstTop) as HTMLButtonElement).click();
    await waitForText(`Swapped ${firstTop} for ${otherTop}`);
    const undo = [...card.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Undo') as HTMLButtonElement;
    undo.click();
    await vi.waitFor(() => expect(pageText()).not.toContain('Swapped'));
    expect(card.textContent).toContain(firstTop);
    expect(fake.deletes.length).toBe(1);
  });
});

describe('Suggest page: why this outfit, in plain words (2026-12-14)', () => {
  it('the card gives reasons in sentences; the points only after "Score details"', async () => {
    await open();
    await press('Suggest outfits');
    await waitForText('Outfit 1');
    expect(pageText()).toContain('Only neutral colours, easy to wear.');
    expect(pageText()).toContain("You haven't worn your grey tee yet.");
    expect(pageText()).not.toContain('/100');
    expect(pageText()).not.toMatch(/Freshness \d+/);
    await showDetails();
    expect(pageText()).toContain('/100');
    expect(pageText()).toMatch(/Freshness \d+\/\d+/);
  });
});

describe('Suggest page: pieces without a type (2026-12-14)', () => {
  it('says how many pieces are never suggested because their type is missing, with a link to set it', async () => {
    fake.items = [...fake.items, piece(9, { name: 'old red sweater', category: 'top', type: null, selected_color: '#d62828' })];
    await open();
    expect(pageText()).toContain('1 piece is never suggested because the type is missing (old red sweater)');
    expect((document.querySelector('a[href="/wardrobe/retag"]') as HTMLAnchorElement)).toBeTruthy();
  });
  it('nothing when every piece has a type', async () => {
    await open();
    expect(pageText()).not.toContain('type is missing');
  });
});

describe('Suggest page: memory of the first cards (check agent 2026-12-14)', () => {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  it('keeps one memory per look and saves the pieces of the first three cards under today', async () => {
    localStorage.clear();
    await open();
    await press('Suggest outfits');
    await waitForText('Outfit 1');
    const saved = JSON.parse(localStorage.getItem('shownTop:everyday') ?? '{}');
    expect(saved[iso(new Date())]).toEqual(expect.arrayContaining([1, 2]));
  });
  // that today's entry does not change today's list is tested in src/lib/shownMemory.test.ts

});

it('an outfit the calendar says was worn yesterday does not lead the list after a reload', async () => {
  const top = (id: number) => piece(id, { name: `top ${id}`, category: 'top', type: 'tshirt', selected_color: '#f5f5f5', colors: ['#f5f5f5'] });
  fake.items = [top(1), top(2), piece(3, { category: 'bottom', type: 'jeans', selected_color: '#111111', colors: ['#111111'] }), piece(4, { category: 'shoes', type: 'sneakers', selected_color: '#f5f5f5', colors: ['#f5f5f5'] })];
  const firstTop = async () => {
    await open();
    await press('Suggest outfits');
    await waitForText('Outfit 2');
    const text = pageText();
    const first = text.indexOf('top 1') < text.indexOf('top 2') ? 1 : 2;
    unmount(app!);
    app = null;
    document.body.innerHTML = '';
    return first;
  };
  const lead = await firstTop();
  const d = new Date(Date.now() - 86400000);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  fake.calendar = [{ date, is_worn: true, outfits: { item_list: [{ id: lead, category: 'top' }, { id: 3, category: 'bottom' }] } }];
  expect(await firstTop()).not.toBe(lead);
  fake.calendar = [];
});
