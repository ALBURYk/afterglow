// Deleting a day: from this device, from the cloud diary (row + photos + voice), and demo days stay hidden.
import { deleteCloudDay } from './cloud';
import { db } from './db';

const HIDDEN_DEMOS = 'afterglow.hiddenDemos';

export function hiddenDemos(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(HIDDEN_DEMOS) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

export async function deleteDay(day: { id: string; isDemo?: boolean }): Promise<void> {
  await db.days.delete(day.id);
  if (day.isDemo) {
    const ids = hiddenDemos();
    ids.add(day.id);
    try {
      localStorage.setItem(HIDDEN_DEMOS, JSON.stringify([...ids]));
    } catch {
      /* private mode: the demo may come back on the next visit */
    }
  } else {
    await deleteCloudDay(day.id);
  }
}
