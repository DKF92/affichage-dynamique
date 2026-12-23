import { type ClassConstructor, plainToInstance, Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, ValidateNested } from 'class-validator';
import {
  Couleur,
  type Zone,
  ZoneDto,
  ZoneFormeDto,
  ZoneImageDto,
  ZoneTexteDto,
  ZoneVideoDto,
} from './zones.dto.js';

const CLASSES = new Map<string | undefined, ClassConstructor<ZoneDto>>([
  ['texte', ZoneTexteDto],
  ['image', ZoneImageDto],
  ['video', ZoneVideoDto],
  ['forme', ZoneFormeDto],
]);

// Décrit ce que l'éditeur a le droit d'envoyer. Tout le reste est refusé ou ignoré.
export class ValiderContenuDto {
  @Couleur()
  couleur: string;

  @IsArray({ message: 'Zones incorrectes.' })
  @ArrayMinSize(1, { message: 'Ajoutez au moins un texte, une image, une vidéo ou une zone.' })
  @ArrayMaxSize(50, { message: '50 zones au maximum.' })
  @ArrayUnique((zone?: ZoneDto) => zone?.id, { message: 'Zones incorrectes.' })
  @ValidateNested({ each: true, message: 'Zone incorrecte.' })
  // Le champ « type » de chaque zone indique la classe qui la vérifie.
  @Transform(({ obj }) =>
    Array.isArray(obj.zones)
      ? obj.zones.map((zone: { type?: string } | null) =>
          plainToInstance(CLASSES.get(zone?.type) ?? ZoneDto, zone ?? {}),
        )
      : obj.zones,
  )
  zones: Zone[];
}
