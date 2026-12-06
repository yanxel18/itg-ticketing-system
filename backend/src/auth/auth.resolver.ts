import { ObjectType, Field } from '@nestjs/graphql';
import { Args, Mutation, Query, Resolver, Context } from '@nestjs/graphql';
import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';

@ObjectType()
export class AuthUser {
  @Field()
  id: string;
  @Field()
  email: string;
  @Field()
  name: string;
  @Field({ nullable: true })
  title?: string;
  @Field()
  role: string;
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
  async login(
    @Args('email', { type: () => String }) email: string,
    @Args('password', { type: () => String }) password: string,
    @Context('req') req?: any,
  ): Promise<LoginResult> {
    // Per-IP brute-force throttling (security audit v2 #5).
    return this.authService.login(email, password, req?.ip ?? 'unknown');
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
}