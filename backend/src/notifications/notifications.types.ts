import { ObjectType, Field, ID, Int } from '@nestjs/graphql';

@ObjectType()
export class GqlSmtpSettings {
  @Field() host: string;
  @Field(() => Int) port: number;
  @Field() secure: boolean;
  @Field() user: string;
  @Field() hasPassword: boolean;
  @Field() fromEmail: string;
  @Field() fromName: string;
}

@ObjectType()
export class GqlEmailTemplate {
  @Field(() => ID) id: string;
  @Field() eventKey: string;
  @Field() name: string;
  @Field() subject: string;
  @Field() body: string;
  @Field() enabled: boolean;
}

@ObjectType()
export class GqlEmailMessage {
  @Field(() => ID) id: string;
  @Field() eventKey: string;
  @Field({ nullable: true }) ticketId?: string;
  @Field() to: string;
  @Field() subject: string;
  @Field() body: string;
  @Field() status: string;
  @Field({ nullable: true }) error?: string;
  @Field() createdAt: Date;
}