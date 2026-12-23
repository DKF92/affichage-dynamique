import { Transform } from 'class-transformer';
import { IsOptional, IsUUID, Matches } from 'class-validator';
import { Nom } from '../comptes/comptes.dto.js';
import { CODE } from './installations.service.js';

const AffichageChoisi = () => IsUUID(undefined, { message: 'Choisissez un affichage.' });

export class RelierEcranDto {
  // Tapé à la main ou lu dans le QR code : espaces, tirets et minuscules sont acceptés.
  @Transform(({ value }) =>
    typeof value === 'string' ? value.replace(/[\s-]/g, '').toUpperCase() : value,
  )
  @Matches(CODE, { message: "Ce code n'est pas correct. Recopiez les 6 caractères de l'écran." })
  code: string;
  @Nom("Nom de l'écran") nom: string;
  @AffichageChoisi() affichageId: string;
}

export class ModifierEcranDto {
  @IsOptional() @Nom("Nom de l'écran") nom?: string;
  @IsOptional() @AffichageChoisi() affichageId?: string;
}
