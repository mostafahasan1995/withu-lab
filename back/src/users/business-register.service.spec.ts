import { ConflictException } from '@nestjs/common';
import type { PhoneLoginService } from '../auth/phone-login.service';
import { ValidationFailedException } from '../common/validation/validation-failed.exception';
import type { PrismaService } from '../prisma/prisma.service';
import {
  BusinessRegisterService,
  hasProfile,
} from './business-register.service';
import type { BusinessUsersService } from './business-users.service';
import type {
  CompleteBusinessProfileDto,
  RegisterBusinessDto,
} from './dto/register-business.dto';

const CITY = '7d1f3c2e-0000-4000-8000-000000000001';
type Profile = Parameters<typeof hasProfile>[0];
const empty: Profile = {
  username: null,
  companyName: null,
  email: null,
  commercialRegistrationNo: null,
  cityId: null,
};

const dto = (over: Partial<RegisterBusinessDto> = {}): RegisterBusinessDto => ({
  phone: '0512345678',
  code: '0000',
  username: 'Mostafa Hasan',
  company_name: 'Al Noor Stays',
  email: 'owner@example.com',
  city_id: CITY,
  commercial_registration_no: '1010123456',
  ...over,
});

function setup(user: Profile = empty, taken: string[] = [], cityExists = true) {
  const update = jest.fn().mockResolvedValue({});
  const findUser = jest.fn().mockResolvedValue(user);
  const prisma = {
    user: {
      findUniqueOrThrow: findUser,
      update,
    },
    city: {
      findFirst: jest.fn().mockResolvedValue(cityExists ? { id: CITY } : null),
    },
  } as unknown as PrismaService;
  // checkCode runs the hook for the account once the code is right, then logs in.
  const checkCode = jest.fn(
    async (
      _actor: string,
      _phone: string,
      _code: string,
      beforeLogin?: (id: string) => Promise<void>,
    ) => {
      await beforeLogin?.('user-1');
      return { id: 'user-1', access_token: 'token' };
    },
  );
  const phoneLogin = { checkCode } as unknown as PhoneLoginService;
  const takenFields = jest.fn().mockResolvedValue(taken);
  const users = { takenFields } as unknown as BusinessUsersService;
  const service = new BusinessRegisterService(prisma, phoneLogin, users);
  return { service, update, checkCode, takenFields, findUser };
}

describe('hasProfile', () => {
  it('is false for an account made by the first login (phone only)', () => {
    expect(hasProfile(empty)).toBe(false);
    expect(hasProfile({ ...empty, username: '  ' })).toBe(false);
  });

  it('is true when any sign-up field is already set', () => {
    for (const field of Object.keys(empty) as (keyof Profile)[]) {
      expect(hasProfile({ ...empty, [field]: 'x' })).toBe(true);
    }
  });
});

describe('BusinessRegisterService', () => {
  it('checks the code like business/checkCode, saves the profile and returns the login', async () => {
    const { service, update, checkCode, takenFields } = setup();

    await expect(service.register(dto())).resolves.toEqual({
      id: 'user-1',
      access_token: 'token',
    });

    expect(checkCode).toHaveBeenCalledWith(
      'business',
      '0512345678',
      '0000',
      expect.any(Function),
    );
    expect(takenFields).toHaveBeenCalledWith(
      { email: 'owner@example.com', commercial_registration_no: '1010123456' },
      'user-1',
    );
    expect(update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: {
        username: 'Mostafa Hasan',
        companyName: 'Al Noor Stays',
        email: 'owner@example.com',
        cityId: CITY,
        commercialRegistrationNo: '1010123456',
      },
    });
  });

  it('leaves the commercial registration number out when it is not given', async () => {
    const { service, update, takenFields } = setup();

    await service.register(dto({ commercial_registration_no: '' }));

    expect(takenFields).toHaveBeenCalledWith(
      { email: 'owner@example.com', commercial_registration_no: undefined },
      'user-1',
    );
    const data = (update.mock.calls[0] as [{ data: object }])[0].data;
    expect(data).not.toHaveProperty('commercialRegistrationNo');
  });

  it('refuses (409) and changes nothing when the account already has a profile', async () => {
    const { service, update } = setup({ ...empty, companyName: 'Old Co' });

    await expect(service.register(dto())).rejects.toThrow(ConflictException);
    expect(update).not.toHaveBeenCalled();
  });

  it('reports a taken email or registration number and an unknown city together (422)', async () => {
    const { service, update } = setup(
      empty,
      ['email', 'commercial_registration_no'],
      false,
    );

    const error = await service.register(dto()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ValidationFailedException);
    expect(
      (error as ValidationFailedException).issues.map((i) => [i.path, i.rule]),
    ).toEqual([
      ['email', 'unique'],
      ['commercial_registration_no', 'unique'],
      ['city_id', 'exists'],
    ]);
    expect(update).not.toHaveBeenCalled();
  });
});

describe('BusinessRegisterService.completeProfile (logged in, then the profile)', () => {
  const fields = (
    over: Partial<CompleteBusinessProfileDto> = {},
  ): CompleteBusinessProfileDto => {
    const { phone: _phone, code: _code, ...rest } = dto();
    return { ...rest, ...over };
  };

  it('saves the profile of the account without any code and answers the account', async () => {
    const { service, update, checkCode, takenFields, findUser } = setup();
    const saved = {
      ...empty,
      id: 'user-1',
      username: 'Mostafa Hasan',
      companyName: 'Al Noor Stays',
      updatedAt: new Date(),
    };
    findUser.mockResolvedValueOnce(empty).mockResolvedValueOnce(saved);

    const answer = await service.completeProfile('user-1', fields());

    expect(checkCode).not.toHaveBeenCalled();
    expect(takenFields).toHaveBeenCalledWith(
      { email: 'owner@example.com', commercial_registration_no: '1010123456' },
      'user-1',
    );
    expect(update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: {
        username: 'Mostafa Hasan',
        companyName: 'Al Noor Stays',
        email: 'owner@example.com',
        cityId: CITY,
        commercialRegistrationNo: '1010123456',
      },
    });
    expect(answer).toMatchObject({
      id: 'user-1',
      username: 'Mostafa Hasan',
      company_name: 'Al Noor Stays',
    });
    expect(answer).not.toHaveProperty('updated_at');
  });

  it('leaves the commercial registration number out when it is empty', async () => {
    const { service, update } = setup();

    await service.completeProfile(
      'user-1',
      fields({ commercial_registration_no: '' }),
    );

    const data = (update.mock.calls[0] as [{ data: object }])[0].data;
    expect(data).not.toHaveProperty('commercialRegistrationNo');
  });

  it('refuses (409 auth.profile_exists) and changes nothing when a profile is set', async () => {
    const { service, update } = setup({ ...empty, email: 'old@example.com' });

    const error = await service
      .completeProfile('user-1', fields())
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).message).toBe('auth.profile_exists');
    expect(update).not.toHaveBeenCalled();
  });

  it('reports a taken email and an unknown city (422) and saves nothing', async () => {
    const { service, update } = setup(empty, ['email'], false);

    const error = await service
      .completeProfile('user-1', fields())
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ValidationFailedException);
    expect(
      (error as ValidationFailedException).issues.map((i) => [i.path, i.rule]),
    ).toEqual([
      ['email', 'unique'],
      ['city_id', 'exists'],
    ]);
    expect(update).not.toHaveBeenCalled();
  });
});
