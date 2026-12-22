import { Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { BaseService } from '../base/base.service.js';
import { entreprises } from '../base/schema-comptes.js';
import { JournalService } from '../comptes/journal.service.js';
import type { Connecte } from '../comptes/sessions.service.js';
import { DirectService } from '../direct/direct.service.js';

@Injectable()
export class EntrepriseService {
  constructor(
    private readonly base: BaseService,
    private readonly direct: DirectService,
    private readonly journal: JournalService,
  ) {}

  async renommer(moi: Connecte, nom: string) {
    await this.base.db.update(entreprises).set({ nom }).where(eq(entreprises.id, moi.entrepriseId));
    await this.journal.noter(moi, `a renommé l'entreprise « ${nom} »`);
  }

  async acces(entrepriseId: string) {
    const [acces] = await this.base.db
      .select({ cle: entreprises.cleEcran, sansCle: entreprises.ecransSansCle })
      .from(entreprises)
      .where(eq(entreprises.id, entrepriseId));
    return acces;
  }

  // À quelle entreprise appartient cet écran ? Les écrans auront chacun leur clé à l'étape 4.
  async trouver(cle: string | undefined): Promise<string | null> {
    if (cle !== undefined && !/^[0-9a-f]{12}$/.test(cle)) return null;
    const [trouvee] = await this.base.db
      .select({ id: entreprises.id })
      .from(entreprises)
      .where(cle ? eq(entreprises.cleEcran, cle) : eq(entreprises.ecransSansCle, true))
      .limit(1);
    return trouvee?.id ?? null;
  }

  // Tous les écrans doivent ensuite être reliés de nouveau.
  async changerCle(moi: Connecte) {
    await this.base.db
      .update(entreprises)
      .set({ cleEcran: sql`default`, ecransSansCle: false })
      .where(eq(entreprises.id, moi.entrepriseId));
    this.direct.couper(
      (poste) => poste.role === 'ecran' && poste.entrepriseId === moi.entrepriseId,
    );
    await this.journal.noter(moi, 'a changé la clé des écrans');
  }
}
