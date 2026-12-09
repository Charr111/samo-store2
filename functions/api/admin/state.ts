import { getCorsHeaders, verifyFirebaseAdminRequest } from '../_auth';
import {
  getIsolateAdminStateIfVersionMatches,
  matchesIfNoneMatch,
  readAdminEmailsFromD1,
  readCatalogSnapshot,
  readD1CatalogVersion,
  sanitizeCatalogStateForClient,
  type Env,
} from '../catalog';

export const onRequestOptions = async (context: {
  request?: Request;
}): Promise<Response> => {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(context?.request),
  });
};

export const onRequestGet = async (context: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  const corsHeaders = getCorsHeaders(context.request);
  try {
    const d1Binding = context.env.DB || context.env.SAMO_D1;

    if (d1Binding) {
      const version = await readD1CatalogVersion(d1Binding);
      const cachedForVersion = version
        ? getIsolateAdminStateIfVersionMatches(version)
        : null;

      const extraAdmins =
        cachedForVersion && Array.isArray(cachedForVersion.admins)
          ? (cachedForVersion.admins as Array<{ email?: string }>)
          : await readAdminEmailsFromD1(d1Binding);

      const authCheck = await verifyFirebaseAdminRequest({
        authorizationHeader: context.request.headers.get('Authorization'),
        d1Db: d1Binding,
        extraAdminEmails: extraAdmins,
      });

      if (!authCheck.authorized) {
        return new Response(
          JSON.stringify({
            error: authCheck.error || 'Unauthorized admin access.',
          }),
          {
            status: authCheck.status,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        );
      }

      if (version) {
        const etag = `"${version}"`;
        if (matchesIfNoneMatch(context.request, etag)) {
          return new Response(null, {
            status: 304,
            headers: {
              ...corsHeaders,
              ETag: etag,
              'Cache-Control': 'no-store, private',
            },
          });
        }

        if (cachedForVersion) {
          return new Response(
            JSON.stringify(sanitizeCatalogStateForClient(cachedForVersion)),
            {
              status: 200,
              headers: {
                ...corsHeaders,
                'Content-Type': 'application/json',
                ETag: etag,
                'Cache-Control': 'no-store, private',
              },
            }
          );
        }
      }

      const snapshot = await readCatalogSnapshot(context.env, {
        forceFresh: true,
        throwOnError: true,
      });
      const resolvedEtag = `"${version || snapshot.updatedAt || Date.now()}"`;

      if (matchesIfNoneMatch(context.request, resolvedEtag)) {
        return new Response(null, {
          status: 304,
          headers: {
            ...corsHeaders,
            ETag: resolvedEtag,
            'Cache-Control': 'no-store, private',
          },
        });
      }

      return new Response(
        JSON.stringify(sanitizeCatalogStateForClient(snapshot)),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            ETag: resolvedEtag,
            'Cache-Control': 'no-store, private',
          },
        }
      );
    }

    const snapshot = await readCatalogSnapshot(context.env, {
      throwOnError: false,
    });
    const extraAdmins = Array.isArray(snapshot.admins)
      ? (snapshot.admins as Array<{ email?: string }>)
      : [];

    const authCheck = await verifyFirebaseAdminRequest({
      authorizationHeader: context.request.headers.get('Authorization'),
      d1Db: undefined,
      extraAdminEmails: extraAdmins,
    });

    if (!authCheck.authorized) {
      return new Response(
        JSON.stringify({
          error: authCheck.error || 'Unauthorized admin access.',
        }),
        {
          status: authCheck.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    return new Response(
      JSON.stringify(sanitizeCatalogStateForClient(snapshot)),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to load admin catalog state.',
      }),
      {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
};
