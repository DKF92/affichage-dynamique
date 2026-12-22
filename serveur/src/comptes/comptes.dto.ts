import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import type { Role } from '../base/schema-comptes.js';
import { ROLES } from './droits.js';

const texte = (transformer: (texte: string) => string) =>
  Transform(({ value }) => (typeof value === 'string' ? transformer(value) : value));

const Nom = (quoi: string) => (cible: object, champ: string) => {
  texte((t) => t.replace(/\s+/g, ' ').trim())(cible, champ);
  Length(1, 80, { message: `${quoi} : de 1 à 80 caractères.` })(cible, champ);
};
const Email = () => (cible: object, champ: string) => {
  texte((t) => t.trim().toLowerCase())(cible, champ);
  IsEmail({}, { message: 'Adresse e-mail incorrecte.' })(cible, champ);
  MaxLength(254, { message: 'Adresse e-mail incorrecte.' })(cible, champ);
};
const NouveauMotDePasse = () =>
  Length(12, 128, { message: 'Mot de passe : 12 caractères au minimum.' });
// Limite la longueur sans rien dire de plus : la règle a pu changer depuis la création du compte.
const MotDePasse = () => Length(1, 128, { message: 'Écrivez votre mot de passe.' });
const Jeton = () => Length(43, 43, { message: "Ce lien n'est pas complet." });
const RoleValide = () => IsIn(ROLES, { message: 'Rôle inconnu.' });

export class ConnexionDto {
  @Email() email: string;
  @MotDePasse() motDePasse: string;
}

export class InscriptionDto {
  @Nom('Entreprise') entreprise: string;
  @Nom('Nom') nom: string;
  @Email() email: string;
  @NouveauMotDePasse() motDePasse: string;
}

export class LienDto {
  @Jeton() jeton: string;
}

export class ChoisirMotDePasseDto extends LienDto {
  @NouveauMotDePasse() motDePasse: string;
}

export class ModifierCompteDto {
  @Nom('Nom') nom: string;
  @Email() email: string;
  // Demandé seulement pour changer d'adresse e-mail.
  @IsOptional() @IsString() @MotDePasse() motDePasse?: string;
}

export class ChangerMotDePasseDto {
  @MotDePasse() actuel: string;
  @NouveauMotDePasse() nouveau: string;
}

export class InviterDto {
  @Nom('Nom') nom: string;
  @Email() email: string;
  @RoleValide() role: Role;
}

export class ChangerRoleDto {
  @RoleValide() role: Role;
}

export class ModifierEntrepriseDto {
  @Nom('Entreprise') nom: string;
}
