import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsHexColor,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

// Les zones d'une affiche, et ce que l'éditeur a le droit d'envoyer pour chacune.
// À garder identique à commun/contenu.ts.
const Nombre = (min: number, max: number, message: string) =>
  applyDecorators(
    IsNumber({ allowNaN: false, allowInfinity: false }, { message }),
    Min(min, { message }),
    Max(max, { message }),
  );
export const Couleur = () => {
  const message = 'Couleur incorrecte.';
  return applyDecorators(IsHexColor({ message }), Length(7, 7, { message }));
};
const Choix = (valeurs: string[]) => IsIn(valeurs, { message: 'Réglage de zone incorrect.' });
const Interrupteur = () => IsBoolean({ message: 'Réglage de zone incorrect.' });

const PLACE = "Place d'une zone incorrecte.";
const TAILLE = 'Taille du texte incorrecte.';

// En pourcentage de l'écran. Une zone peut dépasser un peu, d'où les valeurs hors de 0 à 100.
class PlaceDto {
  @Nombre(-200, 100, PLACE) x: number;
  @Nombre(-200, 100, PLACE) y: number;
  @Nombre(0.5, 300, PLACE) l: number;
  @Nombre(0.5, 300, PLACE) h: number;
  @Nombre(-360, 360, PLACE) rotation: number;
}

class PlacesDto {
  @IsObject({ message: PLACE })
  @ValidateNested({ message: PLACE })
  @Type(() => PlaceDto)
  portrait: PlaceDto;

  @IsObject({ message: PLACE })
  @ValidateNested({ message: PLACE })
  @Type(() => PlaceDto)
  paysage: PlaceDto;
}

class TaillesDto {
  @Nombre(10, 900, TAILLE) portrait: number;
  @Nombre(10, 900, TAILLE) paysage: number;
}

export class ZoneDto {
  @Matches(/^[a-z0-9-]{1,40}$/i, { message: 'Zone incorrecte.' })
  id: string;

  @IsIn(['texte', 'image', 'video', 'forme'], { message: 'Type de zone inconnu.' })
  type: string;

  @IsObject({ message: PLACE })
  @ValidateNested({ message: PLACE })
  @Type(() => PlacesDto)
  places: PlacesDto;

  @Nombre(5, 100, 'Opacité incorrecte.')
  opacite: number;

  @Nombre(0, 540, 'Arrondi incorrect.')
  arrondi: number;
}

export class ZoneTexteDto extends ZoneDto {
  declare type: 'texte';

  @IsString({ message: 'Texte attendu.' })
  @MaxLength(1000, { message: 'Texte : 1000 caractères au maximum.' })
  texte: string;

  @Couleur()
  couleur: string;

  @IsOptional()
  @Couleur()
  fond: string | null = null;

  @Choix(['inter', 'montserrat', 'oswald', 'playfair', 'pacifico'])
  police: string;

  @Interrupteur()
  gras: boolean;

  @Interrupteur()
  italique: boolean;

  @Choix(['gauche', 'centre', 'droite'])
  alignement: string;

  @Choix(['haut', 'milieu', 'bas'])
  vertical: string;

  @IsOptional()
  @IsObject({ message: TAILLE })
  @ValidateNested({ message: TAILLE })
  @Type(() => TaillesDto)
  tailles: TaillesDto | null = null;
}

export class ZoneImageDto extends ZoneDto {
  declare type: 'image';

  @IsString({ message: 'Image incorrecte.' })
  image: string;

  @Choix(['entiere', 'floue', 'remplir'])
  ajustement: string;
}

export class ZoneVideoDto extends ZoneDto {
  declare type: 'video';

  @IsString({ message: 'Vidéo incorrecte.' })
  video: string;

  @Choix(['entiere', 'floue', 'remplir'])
  ajustement: string;
}

export class ZoneFormeDto extends ZoneDto {
  declare type: 'forme';

  @Choix(['rectangle', 'ellipse'])
  forme: string;

  @Couleur()
  couleur: string;
}

export type Zone = ZoneTexteDto | ZoneImageDto | ZoneVideoDto | ZoneFormeDto;
