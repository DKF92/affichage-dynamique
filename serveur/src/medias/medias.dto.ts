import { IsString, Length } from 'class-validator';

export class DeposerMediaDto {
  @IsString({ message: 'Nom du fichier attendu.' })
  @Length(1, 255, { message: 'Nom du fichier : 255 caractères au maximum.' })
  nom: string;
}
