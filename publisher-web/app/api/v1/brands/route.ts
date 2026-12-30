import { handle } from '../../../../lib/server/context';
import { createBrand, getBrands } from '../../../../lib/server/brands';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handle(() => getBrands(request));
export const POST = (request: Request) => handle(() => createBrand(request));
