import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { adressesReseau } from './adresses.js';

@Controller('api/adresses')
export class ReseauController {
  @Get()
  lister(@Req() requete: Request): string[] {
    return adressesReseau().map((ip) => `http://${ip}:${requete.socket.localPort}`);
  }
}
