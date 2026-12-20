import { oauthConfig } from '@/config/oauth';
import { find42Account, create42Account } from '@/modules/auth/repositories/oauth.repository';
import { oauthProfileSchema, type OAuthProfile } from "../schemas/oauth-profile.schema";
import { oauthTokenSchema, type OAuthToken } from "../schemas/oauth-token.schema";
import { AppError } from '@/errors/app-error';

export async function resolve42User(profile: OAuthProfile) {
    const existingUser = await find42Account(String(profile.id));

    if (existingUser) {
        return existingUser;
    }

    return await create42Account(profile);
}

export async function exchangeAuthorizationCode(code: string): Promise<OAuthToken> {
    const form = new FormData();
    form.append('grant_type', 'authorization_code');
    form.append('client_id', oauthConfig.clientId);
    form.append('client_secret', oauthConfig.clientSecret);
    form.append('code', code);
    form.append('redirect_uri', oauthConfig.redirectUri);

    let response: Response;

    try {
        response = await fetch(oauthConfig.tokenUrl, {
            method: 'POST',
            body: form
        });
    } catch {
        throw new AppError(
            'Failed to connect to 42 authentication service.',
            502,
            'OAUTH_TOKEN_REQUEST_FAILED'
        );
    }

    let data: unknown;

    try {
        data = await response.json();
    } catch {
        throw new AppError(
            '42 returned an invalid token response.',
            502,
            'OAUTH_TOKEN_INVALID_RESPONSE'
        );
    }

    if (!response.ok) {
        throw new AppError(
            'Failed to exchange authorization code with 42.',
            502,
            'OAUTH_TOKEN_REQUEST_FAILED'
        );
    }

    const result = oauthTokenSchema.safeParse(data);

    if (!result.success) {
        throw new AppError(
            '42 returned an unexpected token response.',
            502,
            'OAUTH_TOKEN_INVALID_RESPONSE'
        );
    }

    return result.data;
}

export async function get42UserProfile(accessToken: string): Promise<OAuthProfile> {
    let response: Response;

    try {
        response = await fetch('https://api.intra.42.fr/v2/me', {
            headers: {
                'Authorization': `Bearer ${accessToken}`
            }
        });
    } catch {
        throw new AppError(
            'Failed to connect to 42 user profile service.',
            502,
            'OAUTH_PROFILE_REQUEST_FAILED'
        );
    }

    let data: unknown;

    try {
        data = await response.json();
    } catch {
        throw new AppError(
            '42 returned an invalid user profile response.',
            502,
            'OAUTH_PROFILE_INVALID_RESPONSE'
        );
    }

    if (!response.ok) {
        throw new AppError(
            'Failed to fetch user profile from 42.',
            502,
            'OAUTH_PROFILE_REQUEST_FAILED'
        );
    }

    const result = oauthProfileSchema.safeParse(data);

    if (!result.success) {
        throw new AppError(
            '42 returned an unexpected user profile response.',
            502,
            'OAUTH_PROFILE_INVALID_RESPONSE'
        );
    }

    return result.data;
}
