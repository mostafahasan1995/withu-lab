import {
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';

/** 500 "Some problem please try again", the old catch-all message. */
export const problem = (): InternalServerErrorException =>
  new InternalServerErrorException('infra.some_problem');

/** 404 "not found data", the old literal. */
export const notFoundData = (): NotFoundException =>
  new NotFoundException('infra.not_found_data');

/** Ids are UUIDs; anything else cannot exist (and would make PostgreSQL fail). */
export const isId = (id: string): boolean => isUUID(id);
