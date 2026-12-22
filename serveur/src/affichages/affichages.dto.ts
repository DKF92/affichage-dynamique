import { IsOptional, IsUUID } from 'class-validator';
import { Nom } from '../comptes/comptes.dto.js';

export class NommerAffichageDto {
  @Nom("Nom de l'affichage") nom: string;
}

export class CreerAffichageDto extends NommerAffichageDto {
  // Pour partir du contenu d'un autre affichage au lieu d'une affiche vierge.
  @IsOptional()
  @IsUUID(undefined, { message: 'Affichage introuvable.' })
  copieDe?: string;
}
