import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';

@Injectable()
export class CodiceIstatPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    const codice = value.trim();
    if (!/^\d{6}$/.test(codice)) {
      throw new BadRequestException('codiceIstat deve essere il codice ISTAT di 6 cifre');
    }
    return codice;
  }
}
