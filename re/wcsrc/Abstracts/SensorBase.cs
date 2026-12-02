using System.Collections.Generic;
using ConnectivityConstants;

namespace Abstracts;

public abstract class SensorBase
{
	protected object parent;

	public ulong identifier;

	public short signalStrengh;

	public string sensorName;

	public string manufacturingNameString;

	public string modelNumberString;

	public string serialNumberString;

	public float powerMultiplier;

	public float cadenceMultiplier;

	public float speedMultiplier;

	public float gradeMultiplier;

	public float lastGradeValue;

	public float lastResistanceCoefficient;

	public bool isConnected;

	protected long Power;

	protected long Cadence;

	protected long Heart;

	protected float Speed;

	protected bool isConnecting;

	protected bool isDisconnectRequested;

	protected bool isDisconnectUnexpected;

	public bool bERGModeState;

	public bool bCalibrationState;

	public bool bHandShakedFTMS;

	public Dictionary<string, int> subscriptions = new Dictionary<string, int>();

	public HexDataUtilities hexUtilities = new HexDataUtilities();

	public CyclingPowerFeatureDataStructure cyclingPowerFeature;

	public CSCFeatureDataStructure cscFeature;

	public RSCFeatureDataStructure rscFeature;

	public FitnessMachineFeatureDataStructure fitnessMachineFeature;

	public FFitnessPowerRange fitnessMachinePowerRange;

	public FFitnessResistanceRange fitnessMachineResistanceRange;

	public FSupportedSpeedRangeDataStructure supportedSpeedRange;

	public SupportedInclinationRangeDataStructure supportedInclinationRange;

	public FSupportedHeartRateRangeDataStructure supportedHeartRateRange;

	public CharacteristicsFeatures features;

	public CalibrationData calibrationData;

	public SensorDescription desc;

	protected T GetParent<T>()
	{
		return (T)parent;
	}

	public SensorBase(object _parent, ulong _identifier, string _deviceName)
	{
		parent = _parent;
		identifier = _identifier;
		sensorName = _deviceName;
		ResetAllData();
		isConnected = false;
		Power = 0L;
		Cadence = 0L;
		Heart = 0L;
		Speed = 0f;
		manufacturingNameString = "";
		modelNumberString = "";
		serialNumberString = "";
		isDisconnectRequested = false;
		isDisconnectUnexpected = false;
		features.hasPowerFrom2A63 = false;
		features.hasCadenceFrom2A63 = false;
		features.hasControllable = false;
		features.hasCadenceFrom2A5B = false;
		features.hasCadenceFrom2AD2 = false;
		features.hasHeartFrom2A37 = false;
		features.powerConnectCallback = false;
		features.cadenceConnectCallback = false;
		features.controllableConnectCallback = false;
		features.heartConnectCallback = false;
		features.runCadenceConnectCallback = false;
		features.treadmillConnectCallback = false;
		features.steeringConnectCallback = false;
		features.hasStrokeRateFromRower = false;
		features.hasCadencefromCE06 = false;
	}

	public virtual SensorDescription GetSensorDescription()
	{
		desc.HardwareProtocolType = EHardwareProtocolType.E_ProtocolNone;
		desc.ManufactureName = manufacturingNameString;
		desc.ModelNumber = modelNumberString;
		desc.SerialNumber = serialNumberString;
		desc.Address = identifier.ToString();
		desc.SensorName = sensorName;
		desc.IsConnected = isConnected;
		desc.HasPower = features.hasPower;
		desc.HasCadence = features.hasCadence;
		desc.HasControllable = features.hasControllable;
		desc.HasHeart = features.hasHeart;
		desc.HasSpeed = features.hasSpeed;
		desc.PowerWithUnit = GetPowerWithUnit();
		desc.CadenceWithUnit = GetCadenceWithUnit();
		desc.HeartWithUnit = GetHeartWithUnit();
		desc.SpeedWithUnit = GetSpeedWithUnit();
		return desc;
	}

	public virtual int GetPower()
	{
		if (Power >= Constants.MAX_POWER_VALUE)
		{
			Power = Constants.MAX_POWER_VALUE;
		}
		else if (Power <= 0)
		{
			return 0;
		}
		if (manufacturingNameString != null && manufacturingNameString.Equals(Constants.WHOOSH_TRAINER_NAME))
		{
			if (powerMultiplier < 1f)
			{
				powerMultiplier = 1f;
			}
			return (int)((float)Power * powerMultiplier);
		}
		return (int)Power;
	}

	public virtual string GetPowerWithUnit()
	{
		return GetPower() + " Watt";
	}

	public virtual int GetCadence()
	{
		if (Cadence >= Constants.MAX_RPM_VALUE)
		{
			Cadence = Constants.MAX_RPM_VALUE;
		}
		else if (Cadence <= 0)
		{
			return 0;
		}
		return (int)Cadence;
	}

	public virtual string GetCadenceWithUnit()
	{
		return GetCadence() + " RPM";
	}

	public virtual int GetHeart()
	{
		if (Heart >= Constants.MAX_HEART_RATE_VALUE)
		{
			Heart = Constants.MAX_HEART_RATE_VALUE;
		}
		else if (Heart <= 0)
		{
			return 0;
		}
		return (int)Heart;
	}

	public virtual string GetHeartWithUnit()
	{
		return GetHeart() + " BPM";
	}

	public virtual float GetSpeed()
	{
		if (Speed >= Constants.MAX_SPEED_VALUE)
		{
			Speed = Constants.MAX_SPEED_VALUE;
		}
		else if (Speed <= 0f)
		{
			return 0f;
		}
		return Speed;
	}

	public virtual string GetSpeedWithUnit()
	{
		return $"{GetSpeed():F2} kph";
	}

	public virtual void ResetAllData()
	{
		ResetLocalData();
		powerMultiplier = 1f;
		cadenceMultiplier = 1f;
		speedMultiplier = 1f;
		gradeMultiplier = 1f;
		features.IsPowerMeasurementFlagRead = false;
		features.IsCSCMeasurementFlagRead = false;
		features.IsHeartRateMeasurementFlagRead = false;
		features.IsIndoorBikeDataFlagRead = false;
		features.IsTreadmillFlagRead = false;
		features.IsRSCFlagRead = false;
	}

	public virtual void ResetLocalData()
	{
		ResetControllableData();
		hexUtilities.ResetAllData();
		Power = 0L;
		Cadence = 0L;
		Heart = 0L;
		Speed = 0f;
		bERGModeState = false;
		bCalibrationState = false;
	}

	public virtual void ResetControllableData()
	{
		lastGradeValue = -100f;
		lastResistanceCoefficient = -100f;
	}

	public virtual bool IsGradeValueUpdated(float gradeValue, float coefficientResistance)
	{
		if (lastGradeValue != gradeValue || lastResistanceCoefficient != coefficientResistance)
		{
			lastGradeValue = gradeValue;
			lastResistanceCoefficient = coefficientResistance;
			return true;
		}
		return false;
	}

	protected virtual void SetDevicePreference()
	{
		if (features.hasPowerFrom2A63 || features.hasPowerFrom2AD2)
		{
			features.hasPower = true;
		}
		if (features.hasPowerFrom2AD2)
		{
			features.getPowerFrom2AD2 = true;
			features.getPowerFrom2A63 = false;
		}
		else if (features.hasPowerFrom2A63)
		{
			features.getPowerFrom2AD2 = false;
			features.getPowerFrom2A63 = true;
		}
		if (features.hasCadenceFrom2A63 || features.hasCadenceFrom2A5B || features.hasCadenceFrom2AD2 || features.hasCadenceFrom2A53)
		{
			features.hasCadence = true;
		}
		if (features.hasCadence)
		{
			if (features.hasCadenceFrom2AD2)
			{
				features.getCadenceFrom2A63 = false;
				features.getCadenceFrom2A5B = false;
				features.getCadenceFrom2A53 = false;
				features.getCadenceFrom2AD2 = true;
			}
			else if (features.hasCadenceFrom2A63)
			{
				features.getCadenceFrom2AD2 = false;
				features.getCadenceFrom2A53 = false;
				features.getCadenceFrom2A5B = false;
				features.getCadenceFrom2A63 = true;
			}
			else if (features.hasCadenceFrom2A5B)
			{
				features.getCadenceFrom2AD2 = false;
				features.getCadenceFrom2A63 = false;
				features.getCadenceFrom2A53 = false;
				features.getCadenceFrom2A5B = true;
			}
			else if (features.hasCadenceFrom2A53)
			{
				features.getCadenceFrom2AD2 = false;
				features.getCadenceFrom2A63 = false;
				features.getCadenceFrom2A5B = false;
				features.getCadenceFrom2A53 = true;
			}
		}
		if (features.hasHeartFrom2A37)
		{
			features.hasHeart = true;
		}
		if (features.hasSpeedFrom2A63 || features.hasSpeedFrom2A5B || features.hasSpeedFrom2A53 || features.hasSpeedFrom2ACD)
		{
			features.hasSpeed = true;
		}
		if (features.hasSpeed)
		{
			if (features.hasSpeedFrom2A5B && !features.hasPowerFrom2A63)
			{
				features.getSpeedFrom2A5B = true;
				features.getSpeedFrom2A63 = false;
				features.getSpeedFrom2AD2 = false;
				features.getSpeedFrom2ACD = false;
				features.getSpeedFrom2A53 = false;
			}
			if (features.hasSpeedFrom2ACD)
			{
				features.getSpeedFrom2ACD = true;
				features.getSpeedFrom2A53 = false;
				features.getSpeedFrom2A5B = false;
				features.getSpeedFrom2A63 = false;
				features.getSpeedFrom2AD2 = false;
			}
			if (features.hasSpeedFrom2A53 && !features.hasSpeedFrom2ACD)
			{
				features.getSpeedFrom2A53 = true;
				features.getSpeedFrom2ACD = false;
				features.getSpeedFrom2A5B = false;
				features.getSpeedFrom2A63 = false;
				features.getSpeedFrom2AD2 = false;
			}
		}
	}
}
