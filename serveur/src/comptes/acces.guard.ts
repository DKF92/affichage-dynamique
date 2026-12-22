import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { type Droit as NomDroit, DROITS } from './droits.js';
import type { Connecte } from './sessions.service.js';

export type Requete = Request & { moi?: Connecte | null };

// @Public() : accessible sans être connecté.
export const Public = () => SetMetadata('public', true);
// @Droit('publier') : réservé aux rôles qui ont ce droit.
export const Droit = (droit: NomDroit) => SetMetadata('droit', droit);
// @Moi() moi: Connecte : la personne connectée.
export const Moi = createParamDecorator(
  (_: unknown, contexte: ExecutionContext) => contexte.switchToHttp().getRequest<Requete>().moi,
);

// Passe avant chaque route, comme un « guard » du routeur Angular. Une route est fermée par défaut :
// oublier une annotation la rend inaccessible, jamais publique.
@Injectable()
export class AccesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(contexte: ExecutionContext): boolean {
    const lire = <T>(cle: string) =>
      this.reflector.getAllAndOverride<T | undefined>(cle, [
        contexte.getHandler(),
        contexte.getClass(),
      ]);
    if (lire<boolean>('public')) return true;
    const { moi } = contexte.switchToHttp().getRequest<Requete>();
    if (!moi) throw new UnauthorizedException('Connectez-vous pour continuer.');
    const droit = lire<NomDroit>('droit');
    if (droit && !DROITS[moi.role].includes(droit)) {
      throw new ForbiddenException('Votre rôle ne permet pas cette action.');
    }
    return true;
  }
}
