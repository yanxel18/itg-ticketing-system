import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks a resolver/mutation as accessible without a JWT. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);