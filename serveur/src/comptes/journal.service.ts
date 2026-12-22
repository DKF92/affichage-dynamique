import { Injectable } from '@nestjs/common';
import { desc, eq, lt } from 'drizzle-orm';
import { BaseService } from '../base/base.service.js';
import { journal } from '../base/schema-comptes.js';

const CONSERVATION = 365 * 24 * 3600_000;

@Injectable()
export class JournalService {
  constructor(private readonly base: BaseService) {}

  async noter(moi: { entrepriseId: string; nom: string }, action: string) {
    await this.base.db
      .insert(journal)
      .values({ entrepriseId: moi.entrepriseId, qui: moi.nom, action });
  }

  lire(entrepriseId: string) {
    return this.base.db
      .select({ id: journal.id, quand: journal.quand, qui: journal.qui, action: journal.action })
      .from(journal)
      .where(eq(journal.entrepriseId, entrepriseId))
      .orderBy(desc(journal.id))
      .limit(100);
  }

  async purger() {
    await this.base.db
      .delete(journal)
      .where(lt(journal.quand, new Date(Date.now() - CONSERVATION)));
  }
}
