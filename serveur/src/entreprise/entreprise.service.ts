import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { BaseService } from '../base/base.service.js';
import { entreprises } from '../base/schema-comptes.js';
import { JournalService } from '../comptes/journal.service.js';
import type { Connecte } from '../comptes/sessions.service.js';

@Injectable()
export class EntrepriseService {
  constructor(
    private readonly base: BaseService,
    private readonly journal: JournalService,
  ) {}

  async renommer(moi: Connecte, nom: string) {
    await this.base.db.update(entreprises).set({ nom }).where(eq(entreprises.id, moi.entrepriseId));
    await this.journal.noter(moi, `a renommé l'entreprise « ${nom} »`);
  }
}
