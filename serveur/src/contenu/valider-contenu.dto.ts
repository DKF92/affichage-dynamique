import { Transform, Type } from 'class-transformer';
import {
  IsHexColor,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const sansEspaces = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const MESSAGE_POSITION = { message: 'Position du texte incorrecte.' };
const MESSAGE_COULEUR = { message: 'Couleur incorrecte.' };

class PositionDto {
  @IsNumber({}, MESSAGE_POSITION)
  @Min(0, MESSAGE_POSITION)
  @Max(100, MESSAGE_POSITION)
  x: number;

  @IsNumber({}, MESSAGE_POSITION)
  @Min(0, MESSAGE_POSITION)
  @Max(100, MESSAGE_POSITION)
  y: number;
}

class PositionsDto {
  @IsOptional()
  @ValidateNested(MESSAGE_POSITION)
  @Type(() => PositionDto)
  portrait?: PositionDto | null;

  @IsOptional()
  @ValidateNested(MESSAGE_POSITION)
  @Type(() => PositionDto)
  paysage?: PositionDto | null;
}

// Décrit ce que la page de saisie a le droit d'envoyer. Tout le reste est refusé ou ignoré.
export class ValiderContenuDto {
  @sansEspaces()
  @IsString({ message: 'Titre : texte attendu.' })
  @MaxLength(80, { message: 'Titre : 80 caractères au maximum.' })
  titre: string;

  @sansEspaces()
  @IsString({ message: 'Message : texte attendu.' })
  @MaxLength(300, { message: 'Message : 300 caractères au maximum.' })
  message: string;

  @IsHexColor(MESSAGE_COULEUR)
  @Length(7, 7, MESSAGE_COULEUR)
  couleur: string;

  // Une nouvelle image (données JPEG) ou l'adresse d'une image déjà enregistrée.
  @IsOptional()
  @IsString({ message: 'Image incorrecte.' })
  image?: string | null;

  @IsOptional()
  @ValidateNested(MESSAGE_POSITION)
  @Type(() => PositionsDto)
  positions?: PositionsDto | null;
}
