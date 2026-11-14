import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MetaPort } from '../../../application/system/meta.port';
import { Meta } from '../../../domain/system/meta';
import { MetaClient } from '../generated/api';
import { mapMeta } from './meta.mapper';

@Injectable()
export class MetaAdapter extends MetaPort {
  private readonly client = inject(MetaClient);

  override async getMeta(): Promise<Meta> {
    return mapMeta(await firstValueFrom(this.client.getMeta()));
  }
}
