// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import { context, service, submission } from './support.mjs';
{
  service.accept(context, submission);
}
