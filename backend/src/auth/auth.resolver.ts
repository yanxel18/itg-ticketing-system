import { ObjectType, Field } from '@nestjs/graphql';
import { Args, Mutation, Query, Resolver, Context } from '@nestjs/graphql';
import { UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';
import { localizedUnauthorized } from '../common/localized-errors';
import { AUTH_LIMIT } from '../common/rate-limit.module';

@ObjectType()
export class AuthUser {
  @Field()
  id: string;
  @Field()
  email: string;
  @Field({ nullable: true })
  username?: string | null;
  @Field()
  name: string;
  @Field({ nullable: true })
  title?: string;
  @Field({ nullable: true })
  base?: string | null;
  @Field()
  role: string;
  // Server-computed effective permissions (role baseline + explicit grants).
  // The frontend gates navigation and bootstrap fetches on this instead of
  // mirroring the role matrix client-side, so per-user grants are honoured
  // without a second definition of the rules drifting from the server's.
  @Field(() => [String])
  permissions: string[];
}

@ObjectType()
export class LoginResult {
  @Field()
  accessToken: string;
  @Field(() => AuthUser)
  user: AuthUser;
}

@Resolver()
export class AuthResolver {
  constructor(private readonly authService: AuthService) {}

  @Mutation(() => LoginResult)
  @Public()
  // Tightest tier (V4-3): credentials are the brute-force target. This is a
  // second, independent layer over the per-IP failure counter in
  // AuthService.login — that one trips only after 10 *failed* attempts and
  // holds the IP for 15 minutes, whereas this throttles request volume and
  // recovers with the window, so sustained guessing is cut off much earlier.
  @Throttle({ default: { limit: AUTH_LIMIT } })
  async login(
    @Args('username', { type: () => String }) username: string,
    @Args('password', { type: () => String }) password: string,
    @Context('req') req?: any,
  ): Promise<LoginResult> {
    // Per-IP brute-force throttling (security audit v2 #5).
    return this.authService.login(username, password, req?.ip ?? 'unknown');
  }

  // Security audit v2 #5: registration is no longer public — an authenticated
  // session is required. Admins manage accounts via createUser (USER_MANAGE).
  @Mutation(() => AuthUser)
  async register(
    @Args('email', { type: () => String }) email: string,
    @Args('name', { type: () => String }) name: string,
    @Args('password', { type: () => String }) password: string,
  ) {
    return this.authService.register(email, name, password);
  }

  @Query(() => AuthUser, { nullable: true })
  async me(@Context('req') req: any) {
    if (!req?.user) return null;
    return this.authService.validateUserById(req.user.sub);
  }

  /** v2 #11: self-service password change (any signed-in user). */
  @Mutation(() => Boolean, { name: 'changeMyPassword' })
  async changeMyPassword(
    @Args('currentPassword', { type: () => String }) currentPassword: string,
    @Args('newPassword', { type: () => String }) newPassword: string,
    @Context('req') req: any,
  ) {
    if (!req?.user) localizedUnauthorized('AUTH_REQUIRED');
    return this.authService.changeMyPassword(
      req.user.sub,
      currentPassword,
      newPassword,
    );
  }
}